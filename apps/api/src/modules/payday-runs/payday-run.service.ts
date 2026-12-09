import type { PaydayRunReason, PaydayRunResult, PaydayRunSummary } from "@paysplit/contracts/admin";
import type { User } from "@supabase/supabase-js";

import { createSupabaseServiceClient } from "../../lib/supabase-service-client.js";
import { ApiError } from "../../middleware/api-errors.js";
import { isSandboxEnabled } from "../../middleware/sandbox-access.js";
import { listAuthUsers, listSalaryAccounts, userAccount, type AdminDataClient } from "../admin/admin.repository.js";
import { verification } from "../admin/admin.service.js";
import { duePaydayPeriod, paydayDepositId } from "./payday-schedule.js";

type SalaryPlan = { payday: number | null; salaryMinor: number | null };
type Outcome = Omit<PaydayRunResult, "userId" | "email">;

// A customer has at most a few unsplit deposits; this bounds the loop if the ledger is ever inconsistent.
const maxSplitsPerCustomer = 12;
let activeRun: Promise<PaydayRunSummary> | null = null;

async function readSalaryPlans(client: AdminDataClient) {
  const plans = new Map<string, SalaryPlan>();
  const size = 250;
  for (let offset = 0;; offset += size) {
    const result = await client.from("salary_preferences")
      .select("user_id, expected_payday, monthly_salary_minor").order("user_id").range(offset, offset + size - 1);
    if (result.error) throw new ApiError(503, "Could not load the saved salary plans.");
    for (const row of result.data) {
      plans.set(row.user_id, {
        payday: row.expected_payday ?? null,
        salaryMinor: row.monthly_salary_minor === null || row.monthly_salary_minor === undefined ? null : Number(row.monthly_salary_minor),
      });
    }
    if (result.data.length < size) return plans;
  }
}

async function exists(client: AdminDataClient, table: "monnify_sandbox_ledger" | "monnify_sandbox_split_runs",
  userId: string, idColumn: "id" | "deposit_id", id: string) {
  const { data, error } = await client.from(table).select(idColumn).eq("user_id", userId).eq(idColumn, id).maybeSingle();
  if (error) throw new ApiError(503, "Could not check the payday records.");
  return data !== null;
}

/** Splits unprocessed deposits oldest first until this month's salary deposit has been split. */
async function splitThroughDeposit(client: AdminDataClient, userId: string, depositId: string): Promise<PaydayRunReason | null> {
  for (let attempt = 0; attempt < maxSplitsPerCustomer; attempt += 1) {
    const review = await client.rpc("review_monnify_sandbox_split", { p_user_id: userId });
    if (review.error?.code === "PS007") return null;
    if (review.error?.code === "PS008") return "no_active_rules";
    if (review.error || !review.data) return "split_failed";

    const { depositId: reviewedId, reviewToken } = review.data as { depositId: string; reviewToken: string };
    const confirmation = await client.rpc("confirm_monnify_sandbox_split", {
      p_user_id: userId, p_deposit_id: reviewedId, p_review_token: reviewToken,
    });
    if (confirmation.error?.code === "PS011") return "no_fundable_rules";
    if (confirmation.error) return "split_failed";
    if (reviewedId === depositId) return null;
  }
  return "split_failed";
}

async function runForCustomer(client: AdminDataClient, user: User, hasAccount: boolean, plan: SalaryPlan | undefined,
  now: Date): Promise<Outcome> {
  const skip = (reason: PaydayRunReason, period: string | null = null): Outcome =>
    ({ period, status: "skipped", reason, depositId: null, amountMinor: null });

  if (!hasAccount) return skip("no_sandbox_account");
  if (!plan?.payday) return skip("no_payday");
  if (!plan.salaryMinor) return skip("no_salary");
  const period = duePaydayPeriod(plan.payday, now);
  if (!period) return skip("before_payday");

  const depositId = paydayDepositId(user.id, period);
  if (await exists(client, "monnify_sandbox_split_runs", user.id, "deposit_id", depositId)) {
    return { ...skip("already_processed", period), depositId, amountMinor: plan.salaryMinor };
  }

  const stage = await verification(client, userAccount(user), Boolean(user.email_confirmed_at));
  if (stage !== "complete") return skip(stage === "unavailable" ? "error" : "kyc_incomplete", period);

  const alreadyFunded = await exists(client, "monnify_sandbox_ledger", user.id, "id", depositId);
  if (!alreadyFunded) {
    const { error } = await client.rpc("post_monnify_sandbox_entry", {
      p_user_id: user.id, p_id: depositId, p_amount_minor: plan.salaryMinor, p_beneficiary_id: null,
    });
    if (error?.code === "PS006") return { ...skip("balance_limit", period), depositId };
    if (error) return { period, status: "failed", reason: "error", depositId, amountMinor: plan.salaryMinor };
    console.info("Payday salary deposit posted", { userId: user.id, period, depositId, amountMinor: plan.salaryMinor });
  }

  const splitIssue = await splitThroughDeposit(client, user.id, depositId);
  const base = { period, depositId, amountMinor: plan.salaryMinor };
  if (!splitIssue) return { ...base, status: "split", reason: null };
  if (splitIssue === "split_failed") return { ...base, status: "failed", reason: splitIssue };
  return alreadyFunded ? { ...base, status: "skipped", reason: splitIssue } : { ...base, status: "funded", reason: splitIssue };
}

async function runPaydayAutomationNow(now: Date): Promise<PaydayRunSummary> {
  if (!isSandboxEnabled()) throw new ApiError(403, "Payday automation runs only in an enabled PaySplit sandbox.");

  const client = createSupabaseServiceClient();
  const [users, accounts, plans] = await Promise.all([listAuthUsers(client), listSalaryAccounts(client), readSalaryPlans(client)]);
  const results: PaydayRunResult[] = [];
  const batchSize = 4;
  for (let offset = 0; offset < users.length; offset += batchSize) {
    results.push(...await Promise.all(users.slice(offset, offset + batchSize).map(async (user) => {
      let outcome: Outcome;
      try {
        outcome = await runForCustomer(client, user, accounts.has(user.id), plans.get(user.id), now);
      } catch (error) {
        console.error("Payday automation failed for a customer", { userId: user.id, error });
        outcome = { period: null, status: "failed", reason: "error", depositId: null, amountMinor: null };
      }
      return { userId: user.id, email: user.email ?? "", ...outcome };
    })));
  }

  const count = (status: PaydayRunResult["status"]) => results.filter((result) => result.status === status).length;
  const summary = {
    ranAt: now.toISOString(),
    // A split result also means its salary deposit was funded during this or an earlier run.
    funded: count("funded") + count("split"), split: count("split"), skipped: count("skipped"), failed: count("failed"),
    results,
  };
  console.info("Payday automation finished", { funded: summary.funded, split: summary.split, skipped: summary.skipped, failed: summary.failed });
  return summary;
}

/** Idempotent: safe to call any number of times a day. Overlapping calls in one process share a single run. */
export function runPaydayAutomation(now = new Date()) {
  activeRun ??= runPaydayAutomationNow(now).finally(() => { activeRun = null; });
  return activeRun;
}
