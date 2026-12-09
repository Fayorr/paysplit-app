import type { SandboxSplitResult } from "@paysplit/contracts/monnify-sandbox";

import { createSupabaseServiceClient } from "../../lib/supabase-service-client.js";
import { ApiError } from "../../middleware/api-errors.js";
import { recordAudit } from "../audit/audit.service.js";
import { notifySalaryReceived, notifySplitSummary } from "../notifications/notification.service.js";
import { deterministicUuid } from "../payday-runs/payday-schedule.js";
import { processUserTransfers } from "../payouts/payout.service.js";

export type SalarySource = "monnify" | "admin_test";
export type AutomaticSplitStatus = "split" | "no_active_rules" | "no_fundable_rules" | "failed";
export type ConfirmedSalary = {
  depositId: string;
  providerReference: string;
  amountMinor: number;
  split: { status: AutomaticSplitStatus; result: SandboxSplitResult | null; detail: string | null };
};

// A customer has at most a few unsplit deposits; this bounds the loop if the ledger is ever inconsistent.
const maxSplitsPerRun = 12;

/** The ledger id of a salary payment is derived from its provider reference, so a repeat cannot post twice. */
export function salaryDepositId(providerReference: string) {
  return deterministicUuid(`salary:${providerReference}`);
}

const creditErrors: Record<string, { status: number; message: string }> = {
  PS001: { status: 400, message: "Enter a valid salary amount." },
  PS002: { status: 409, message: "This customer has no PaySplit salary account yet." },
  PS003: { status: 409, message: "This payment reference was already recorded with a different amount." },
  PS006: { status: 409, message: "The sandbox salary balance cannot exceed ₦10,000,000." },
  "23505": { status: 409, message: "This payment reference belongs to another salary account." },
};

/**
 * Runs the customer's active rules over every confirmed, unsplit deposit, oldest first (FR-18).
 * Returns the outcome for the given deposit.
 */
export async function runAutomaticSplit(userId: string, depositId: string): Promise<ConfirmedSalary["split"]> {
  const client = createSupabaseServiceClient();
  let outcome: ConfirmedSalary["split"] = { status: "failed", result: null, detail: "The split did not reach this deposit." };
  for (let attempt = 0; attempt < maxSplitsPerRun; attempt += 1) {
    const review = await client.rpc("review_monnify_sandbox_split", { p_user_id: userId });
    if (review.error?.code === "PS007") return outcome.result ? outcome : { status: "split", result: null, detail: "Already split." };
    if (review.error?.code === "PS008") return { status: "no_active_rules", result: null, detail: "No active split rules. The salary stays in the salary account." };
    if (review.error || !review.data) return { status: "failed", result: null, detail: "Could not review the split." };

    const { depositId: reviewedId, reviewToken } = review.data as { depositId: string; reviewToken: string };
    const confirmation = await client.rpc("confirm_monnify_sandbox_split", {
      p_user_id: userId, p_deposit_id: reviewedId, p_review_token: reviewToken, p_trigger: "automatic",
    });
    if (confirmation.error?.code === "PS010") continue; // Funds changed between review and confirm: review again.
    if (confirmation.error?.code === "PS011") {
      if (reviewedId === depositId) return { status: "no_fundable_rules", result: null, detail: "No active rule could be funded from this salary." };
      // An older deposit with nothing fundable would block newer ones forever; it stays unsplit and we stop.
      return { status: "no_fundable_rules", result: null, detail: "An earlier salary payment has no fundable rules." };
    }
    if (confirmation.error) return { status: "failed", result: null, detail: "Could not confirm the split." };

    const result = confirmation.data as SandboxSplitResult;
    await recordAudit({ actorId: null, userId, action: "split.automatic", targetId: reviewedId,
      detail: { allocatedMinor: result.allocatedMinor, remainingMinor: result.remainingMinor } });
    await notifySplitSummary(userId, reviewedId, result);
    if (reviewedId === depositId) outcome = { status: "split", result, detail: null };
  }
  return outcome;
}

/**
 * The one entry point for confirmed salary: a verified Monnify payment or an admin test pay-in.
 * It credits the salary account, starts the automatic split, and sends any beneficiary transfers.
 */
export async function creditConfirmedSalary(input: {
  userId: string; providerReference: string; amountMinor: number; source: SalarySource;
}): Promise<ConfirmedSalary> {
  const depositId = salaryDepositId(input.providerReference);
  const { error } = await createSupabaseServiceClient().rpc("post_monnify_sandbox_entry", {
    p_user_id: input.userId, p_id: depositId, p_amount_minor: input.amountMinor, p_beneficiary_id: null,
    p_source: input.source, p_provider_reference: input.providerReference,
  });
  if (error) {
    const rejection = creditErrors[error.code];
    if (rejection) throw new ApiError(rejection.status, rejection.message, error.code);
    throw new ApiError(503, "Could not record the confirmed salary payment.");
  }

  await recordAudit({ actorId: null, userId: input.userId, action: "salary.received", targetId: depositId,
    detail: { source: input.source, providerReference: input.providerReference, amountMinor: input.amountMinor } });
  await notifySalaryReceived(input.userId, depositId, input.amountMinor, input.source);

  const split = await runAutomaticSplit(input.userId, depositId);
  await processUserTransfers(input.userId);
  return { depositId, providerReference: input.providerReference, amountMinor: input.amountMinor, split };
}
