import type {
  SandboxSplitConfirmation, SandboxSplitResult, SandboxSplitReview,
} from "@paysplit/contracts/monnify-sandbox";

import { createSupabaseServiceClient } from "../../lib/supabase-service-client.js";
import { ApiError } from "../../middleware/api-errors.js";
import { isSandboxEnabled } from "../../middleware/sandbox-access.js";
import type { VerifiedSessionLocals } from "../../middleware/verified-session.js";
import { recordAudit } from "../audit/audit.service.js";
import { processUserTransfers } from "../payouts/payout.service.js";
import { getIdentityVerificationProgress } from "../identity-verification/identity-verification.service.js";

type Session = VerifiedSessionLocals["session"];

const reviewErrors: Record<string, string> = {
  PS002: "Set up your sandbox salary account before running a split.",
  PS007: "Nothing to split right now: every salary payment has already been split. Pay Salary splits each payment as it arrives, so Run Now is only needed for a payment that has not been split yet.",
  PS008: "Activate at least one split rule first.",
  PS009: "This sandbox deposit has already been split. Open a new review.",
  PS010: "Your available funds or active rules changed. Open a new review.",
  PS011: "None of your active rules can be funded from this deposit.",
};

async function requireSandboxVerification(session: Session) {
  if (!isSandboxEnabled()) throw new ApiError(403, "Run Now is currently available in an enabled PaySplit sandbox.");
  const { stage } = await getIdentityVerificationProgress(session);
  if (stage !== "complete") {
    throw new ApiError(409, "Complete sandbox identity and liveness checks before running a split.", "SPLIT_KYC_REQUIRED");
  }
}

function requireReviewData<T>(data: T | null, error: { code: string } | null): T {
  const message = error && reviewErrors[error.code];
  if (error && message) throw new ApiError(409, message, error.code);
  if (error || data === null) throw new ApiError(503, "Could not confirm the sandbox split. Try again.");
  return data;
}

export async function reviewSandboxSplit(session: Session): Promise<SandboxSplitReview> {
  await requireSandboxVerification(session);
  const { data, error } = await createSupabaseServiceClient().rpc("review_monnify_sandbox_split", {
    p_user_id: session.account.id,
  });
  return requireReviewData(data, error);
}

export async function confirmSandboxSplit(session: Session, input: SandboxSplitConfirmation): Promise<SandboxSplitResult> {
  await requireSandboxVerification(session);
  const { data, error } = await createSupabaseServiceClient().rpc("confirm_monnify_sandbox_split", {
    p_user_id: session.account.id,
    p_deposit_id: input.depositId,
    p_review_token: input.reviewToken,
    p_trigger: "manual",
  });
  const result = requireReviewData(data, error);
  await recordAudit({ actorId: session.account.id, userId: session.account.id, action: "split.manual", targetId: input.depositId,
    detail: { allocatedMinor: result.allocatedMinor } });
  await processUserTransfers(session.account.id);
  return result;
}
