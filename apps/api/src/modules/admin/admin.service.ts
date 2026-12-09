import type {
  AdminAccount, AdminOverview, AdminPayIn, AdminPayInResult, AdminProfileInput, AdminSalaryReceipt, AdminUser, AdminUserDetails,
} from "@paysplit/contracts/admin";
import type { Account } from "@paysplit/contracts/auth";
import type { SandboxAccount, SandboxDepositInput } from "@paysplit/contracts/monnify-sandbox";
import type { User } from "@supabase/supabase-js";

import { createSupabaseServiceClient } from "../../lib/supabase-service-client.js";
import { ApiError } from "../../middleware/api-errors.js";
import { isSandboxAdmin } from "../../middleware/sandbox-access.js";
import type { VerifiedSessionLocals } from "../../middleware/verified-session.js";
import { beneficiaryRepository } from "../beneficiaries/beneficiary.repository.js";
import { getIdentityVerificationProgress } from "../identity-verification/identity-verification.service.js";
import { recordAudit } from "../audit/audit.service.js";
import { linkSandboxAccount, readSandboxLedger } from "../monnify-sandbox/sandbox-ledger.service.js";
import { transferStatusesFor } from "../payouts/payout.service.js";
import { creditConfirmedSalary, salaryDepositId } from "../salary-intake/salary-intake.service.js";
import { getProfile } from "../profile/profile.service.js";
import { getExpectedPayday, getSalaryIncome } from "../salary-preferences/salary-preferences.service.js";
import { splitRuleRepository } from "../split-rules/split-rule.repository.js";
import { walletRepository } from "../wallets/wallet.repository.js";
import { listWallets } from "../wallets/wallet.service.js";
import {
  findAuthUser, listAuthUsers, listSalaryAccounts, readSalaryReceipts, readSimulatedDeposits, userAccount, type AdminDataClient,
} from "./admin.repository.js";

type CustomerDataClient = VerifiedSessionLocals["session"]["client"];

function customerDataClient(client: AdminDataClient): CustomerDataClient {
  // Supabase SSR and supabase-js declare the same client through different module
  // entry points. This adapter is used only for explicitly owner-scoped data reads.
  return client as unknown as CustomerDataClient;
}

export async function verification(client: AdminDataClient, account: Account, confirmed: boolean): Promise<AdminUser["verification"]> {
  if (!confirmed) return "not_started";
  try {
    return (await getIdentityVerificationProgress({ client: customerDataClient(client), account })).stage;
  } catch {
    return "unavailable";
  }
}

async function requireFundingEligibility(admin: Account, userId: string) {
  if (!isSandboxAdmin(admin)) throw new ApiError(403, "Admin access is required.", "ADMIN_REQUIRED");

  const client = createSupabaseServiceClient();
  const user = await findAuthUser(client, userId);
  const stage = await verification(client, userAccount(user), Boolean(user.email_confirmed_at));
  if (stage === "unavailable") throw new ApiError(503, "Could not check this customer’s verification. Try again shortly.");
  if (stage !== "complete") {
    throw new ApiError(409, "This customer must complete sandbox identity and liveness checks first.", "SANDBOX_KYC_REQUIRED");
  }
}

export async function getAdminFundingLedger(admin: Account, userId: string) {
  await requireFundingEligibility(admin, userId);
  return readSandboxLedger(userId);
}

export async function setupAdminSandboxAccount(admin: Account, userId: string) {
  await requireFundingEligibility(admin, userId);
  const ledger = await linkSandboxAccount(userId);
  await recordAudit({ actorId: admin.id, userId, action: "admin.salary_account_linked", targetId: ledger.account.reference });
  return ledger;
}

/**
 * FR-32 test pay-in. It enters through the same confirmed-salary intake as a verified Monnify
 * notification, so the automatic split, transfers, ledger and emails all follow the customer flow.
 */
export async function fundAdminSandboxAccount(admin: Account, userId: string, input: SandboxDepositInput): Promise<AdminPayInResult> {
  await requireFundingEligibility(admin, userId);
  const providerReference = `ADMIN-TEST|${input.id}`;
  const client = createSupabaseServiceClient();
  const depositId = salaryDepositId(providerReference);

  const confirmed = await creditConfirmedSalary({ userId, providerReference, amountMinor: input.amountMinor, source: "admin_test" });
  const status = confirmed.split.status === "split" ? "split" : confirmed.split.status === "failed" ? "failed" : "no_split";
  const { error } = await client.from("admin_pay_ins").upsert({
    deposit_id: depositId, user_id: userId, admin_id: admin.id, amount_minor: input.amountMinor,
    provider_reference: providerReference, status, split_result: confirmed.split.result, detail: confirmed.split.detail,
  }, { onConflict: "deposit_id", ignoreDuplicates: true });
  if (error) console.error("Admin pay-in record failed", { code: error.code });
  await recordAudit({ actorId: admin.id, userId, action: "admin.pay_in", targetId: depositId,
    detail: { amountMinor: input.amountMinor, providerReference, splitStatus: confirmed.split.status } });

  const ledger = await readSandboxLedger(userId);
  if (!ledger) throw new ApiError(503, "Could not load the updated sandbox balance.");
  return { ...ledger, payIn: { ...confirmed, status, adminId: admin.id, createdAt: new Date().toISOString() } };
}

export async function listAdminPayIns(limit = 50): Promise<AdminPayIn[]> {
  const { data, error } = await createSupabaseServiceClient().from("admin_pay_ins")
    .select("deposit_id, user_id, admin_id, amount_minor, provider_reference, status, split_result, detail, created_at")
    .order("created_at", { ascending: false }).limit(limit);
  if (error) throw new ApiError(503, "Could not load the admin pay-ins.");
  // Keys stay unique across pay-ins: one destination can appear in many splits.
  const allMovements = data.flatMap((row) => Object.entries((row.split_result?.movementIds ?? {}) as Record<string, string>)
    .filter(([key]) => key.startsWith("beneficiary:")).map(([, id]) => [`beneficiary:${id}`, id]));
  const statuses = await transferStatusesFor({ movementIds: Object.fromEntries(allMovements) });
  return data.map((row) => ({
    transferStatuses: Object.fromEntries(Object.values((row.split_result?.movementIds ?? {}) as Record<string, string>)
      .filter((id) => statuses[id]).map((id) => [id, statuses[id]!])),
    depositId: row.deposit_id, userId: row.user_id, adminId: row.admin_id, amountMinor: Number(row.amount_minor),
    providerReference: row.provider_reference, status: row.status, result: row.split_result, detail: row.detail, createdAt: row.created_at,
  }));
}

type SimulatedDepositRow = Awaited<ReturnType<typeof readSimulatedDeposits>>[number];

function simulatedReceipt(row: SimulatedDepositRow): AdminSalaryReceipt {
  return { reference: row.id, source: "simulated", userId: row.user_id, amountMinor: Number(row.amount_minor), verifiedAt: row.created_at };
}

function newestFirst(a: AdminSalaryReceipt, b: AdminSalaryReceipt) {
  return b.verifiedAt.localeCompare(a.verifiedAt) || a.reference.localeCompare(b.reference);
}

async function describeUser(client: AdminDataClient, user: User, salaryAccount: SandboxAccount | null,
  totalReceivedMinor: number): Promise<AdminUser> {
  const account = userAccount(user);
  const emailVerified = Boolean(user.email_confirmed_at);
  const [profile, status, payday, income] = await Promise.all([
    getProfile(customerDataClient(client), account.id), verification(client, account, emailVerified),
    getExpectedPayday(customerDataClient(client), account.id), getSalaryIncome(customerDataClient(client), account.id),
  ]);

  return {
    account, joinedAt: user.created_at, emailVerified, country: profile?.country ?? null, verification: status,
    salaryAccount, payday: payday?.dayOfMonth ?? null, monthlySalaryMinor: income.monthlySalaryMinor, totalReceivedMinor,
  };
}

export async function adminOverview(): Promise<AdminOverview> {
  const client = createSupabaseServiceClient();
  const [authUsers, accounts, collectionRows, depositRows] = await Promise.all([
    listAuthUsers(client), listSalaryAccounts(client), readSalaryReceipts(client), readSimulatedDeposits(client),
  ]);

  const accountOwners = new Map(Array.from(accounts, ([id, account]) => [account.reference, id]));
  const totals = new Map<string, number>();
  const receipts: AdminSalaryReceipt[] = [
    ...collectionRows.map((row): AdminSalaryReceipt => ({
      reference: row.transaction_reference, source: "monnify", userId: accountOwners.get(row.account_reference) ?? null,
      amountMinor: row.amount_paid_minor, verifiedAt: row.verified_at,
    })),
    ...depositRows.map(simulatedReceipt),
  ].sort(newestFirst);
  for (const { userId, amountMinor } of receipts) {
    if (userId) totals.set(userId, (totals.get(userId) ?? 0) + amountMinor);
  }

  const users: AdminUser[] = [];
  const batchSize = 8;
  for (let offset = 0; offset < authUsers.length; offset += batchSize) {
    users.push(...await Promise.all(authUsers.slice(offset, offset + batchSize).map((user) =>
      describeUser(client, user, accounts.get(user.id) ?? null, totals.get(user.id) ?? 0))));
  }

  return {
    users: users.sort((a, b) => b.joinedAt.localeCompare(a.joinedAt)),
    confirmedSalaryMinor: receipts.reduce((total, receipt) => total + receipt.amountMinor, 0),
    receipts,
  };
}

export async function adminUserDetails(admin: Account, id: string): Promise<AdminUserDetails> {
  const client = createSupabaseServiceClient();
  const authUser = await findAuthUser(client, id);
  const session = { client: customerDataClient(client), account: userAccount(authUser) };
  const [profile, wallets, beneficiaries, rules, sandbox] = await Promise.all([
    getProfile(session.client, id),
    listWallets(walletRepository(session)),
    beneficiaryRepository(session).list(),
    splitRuleRepository(session).list(),
    readSandboxLedger(id),
  ]);
  if (rules.error) throw new ApiError(503, "Could not load this user’s records.");
  const account = sandbox?.account ?? null;
  const [rows, depositRows] = account
    ? await Promise.all([readSalaryReceipts(client, account.reference), readSimulatedDeposits(client, id)])
    : [[], []];
  const receipts: AdminSalaryReceipt[] = [
    ...rows.map((receipt): AdminSalaryReceipt => ({
      reference: receipt.transaction_reference, source: "monnify", userId: id,
      amountMinor: receipt.amount_paid_minor, verifiedAt: receipt.verified_at,
    })),
    ...depositRows.map(simulatedReceipt),
  ].sort(newestFirst);
  const user = await describeUser(client, authUser, account, receipts.reduce((total, receipt) => total + receipt.amountMinor, 0));
  await recordAudit({ actorId: admin.id, userId: id, action: "admin.user_viewed" });
  return { user, phoneLastFour: profile?.phoneNumber.slice(-4) ?? null, wallets, beneficiaries, rules: rules.data, sandbox, receipts };
}

export async function adminAccount(account: Account): Promise<AdminAccount> {
  const client = createSupabaseServiceClient();
  const [user, profile] = await Promise.all([findAuthUser(client, account.id), getProfile(customerDataClient(client), account.id)]);
  const savedPhone = user.user_metadata.admin_contact_phone;
  return {
    ...userAccount(user), createdAt: user.created_at,
    phone: typeof savedPhone === "string" ? savedPhone : profile?.phoneNumber ?? "",
  };
}

export async function updateAdminProfile(
  session: VerifiedSessionLocals["session"], input: AdminProfileInput,
): Promise<AdminAccount> {
  const { data, error } = await session.client.auth.updateUser({
    data: { first_name: input.firstName, last_name: input.lastName, admin_contact_phone: input.phone },
  });
  if (error || !data.user) throw new ApiError(503, "Could not save your admin profile.");
  await recordAudit({ actorId: session.account.id, userId: session.account.id, action: "admin.profile_updated" });
  return { ...userAccount(data.user), createdAt: data.user.created_at, phone: input.phone };
}
