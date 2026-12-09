import type { Account } from "@paysplit/contracts/auth";
import type { SandboxDepositInput, SandboxLedger, SandboxOverview } from "@paysplit/contracts/monnify-sandbox";

import { createMonnifySandboxAccount } from "../../integrations/monnify/sandbox.js";
import { createSupabaseServiceClient } from "../../lib/supabase-service-client.js";
import { ApiError } from "../../middleware/api-errors.js";
import { isSandboxAdmin, isSandboxEnabled } from "../../middleware/sandbox-access.js";
import { recordAudit } from "../audit/audit.service.js";
import { processUserTransfers } from "../payouts/payout.service.js";

export async function readSandboxLedger(userId: string): Promise<SandboxLedger | null> {
  const { data, error } = await createSupabaseServiceClient().rpc("monnify_sandbox_overview", { p_user_id: userId });
  if (error) throw new ApiError(503, "Could not load the sandbox balance.");
  return data;
}

export async function getSandboxOverview(account: Account): Promise<SandboxOverview> {
  return { isAdmin: isSandboxAdmin(account), ledger: isSandboxEnabled() ? await readSandboxLedger(account.id) : null };
}

export async function linkSandboxAccount(userId: string) {
  const existing = await readSandboxLedger(userId);
  if (existing) return existing;

  const reservation = await createMonnifySandboxAccount(userId);
  const { error } = await createSupabaseServiceClient().from("monnify_sandbox_accounts").upsert({
    user_id: userId,
    account_reference: reservation.reference,
    bank_name: reservation.bankName,
    account_last_four: reservation.accountLastFour,
  }, { onConflict: "user_id", ignoreDuplicates: true });
  if (error?.code === "23505") throw new ApiError(409, "That sandbox account is already linked.");
  if (error) throw new ApiError(503, "Could not link the sandbox account.");

  const ledger = await readSandboxLedger(userId);
  if (ledger?.account.reference !== reservation.reference) throw new ApiError(409, "Could not confirm this sandbox account link.");
  return ledger;
}

const movementErrors: Record<string, { status: number; message: string }> = {
  PS001: { status: 400, message: "Enter a valid sandbox amount." },
  PS002: { status: 409, message: "Set up this customer’s sandbox salary account first." },
  PS003: { status: 409, message: "This reference is already linked to a different movement." },
  PS004: { status: 404, message: "That beneficiary is no longer available." },
  PS005: { status: 409, message: "There isn’t enough in your sandbox account for this disbursement." },
  PS006: { status: 409, message: "The sandbox balance cannot exceed ₦10,000,000." },
};

async function postSandboxMovement(userId: string, input: SandboxDepositInput, beneficiaryId: string | null) {
  const { error } = await createSupabaseServiceClient().rpc("post_monnify_sandbox_entry", {
    p_user_id: userId,
    p_id: input.id,
    p_amount_minor: input.amountMinor,
    p_beneficiary_id: beneficiaryId,
  });
  if (error) {
    const rejection = movementErrors[error.code];
    if (rejection) throw new ApiError(rejection.status, rejection.message, error.code);
    throw new ApiError(503, "Could not confirm the sandbox movement. Retry with the same details.");
  }
  const ledger = await readSandboxLedger(userId);
  if (!ledger) throw new ApiError(503, "Could not load the updated sandbox balance.");
  return ledger;
}

export async function recordSandboxDisbursement(account: Account, input: SandboxDepositInput & { beneficiaryId: string }) {
  if (!isSandboxEnabled()) throw new ApiError(403, "Disbursements are available in an enabled PaySplit sandbox.");
  await postSandboxMovement(account.id, input, input.beneficiaryId);
  await recordAudit({ actorId: account.id, userId: account.id, action: "payout.requested", targetId: input.id,
    detail: { amountMinor: input.amountMinor, beneficiaryId: input.beneficiaryId } });
  // The movement created a beneficiary transfer in the same database transaction; send it now.
  await processUserTransfers(account.id);
  const ledger = await readSandboxLedger(account.id);
  if (!ledger) throw new ApiError(503, "Could not load the updated sandbox balance.");
  return ledger;
}
