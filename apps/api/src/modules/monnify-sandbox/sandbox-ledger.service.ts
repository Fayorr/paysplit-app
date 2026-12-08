import type { Account } from "@paysplit/contracts/auth";
import type { SandboxDepositInput, SandboxLedger, SandboxOverview } from "@paysplit/contracts/monnify-sandbox";

import { getMonnifySandboxAccount } from "../../integrations/monnify/sandbox.js";
import { createSupabaseServiceClient } from "../../lib/supabase-service-client.js";
import { ApiError } from "../../middleware/api-errors.js";

function isLoopback(value: string | undefined) {
  if (!value) return false;
  try {
    const { hostname, protocol } = new URL(value);
    return protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
  } catch {
    return false;
  }
}

function hasSandboxAccess(account: Account) {
  return process.env.NODE_ENV !== "production" &&
    isLoopback(process.env.SUPABASE_URL) && isLoopback(process.env.WEB_ORIGIN ?? "http://localhost:3000") &&
    account.email.toLowerCase() === process.env.MONNIFY_SANDBOX_ADMIN_EMAIL?.trim().toLowerCase();
}

function requireSandboxAccess(account: Account) {
  if (!hasSandboxAccess(account)) throw new ApiError(403, "Sandbox access is limited to the configured local admin.");
}

async function readLedger(userId: string): Promise<SandboxLedger | null> {
  const { data, error } = await createSupabaseServiceClient().rpc("monnify_sandbox_overview", { p_user_id: userId });
  if (error) throw new ApiError(503, "Could not load the sandbox balance.");
  return data;
}

export async function getSandboxOverview(account: Account): Promise<SandboxOverview> {
  const isAdmin = hasSandboxAccess(account);
  return { isAdmin, ledger: isAdmin ? await readLedger(account.id) : null };
}

export async function linkSandboxAccount(account: Account, reference: string) {
  requireSandboxAccess(account);
  const existing = await readLedger(account.id);
  if (existing?.account.reference === reference) return existing;
  if (existing) throw new ApiError(409, "This user already has a linked sandbox account.");

  const reservation = await getMonnifySandboxAccount(reference);
  const { error } = await createSupabaseServiceClient().from("monnify_sandbox_accounts").upsert({
    user_id: account.id,
    account_reference: reservation.reference,
    bank_name: reservation.bankName,
    account_last_four: reservation.accountLastFour,
  }, { onConflict: "user_id", ignoreDuplicates: true });
  if (error?.code === "23505") throw new ApiError(409, "That sandbox account is already linked.");
  if (error) throw new ApiError(503, "Could not link the sandbox account.");

  const ledger = await readLedger(account.id);
  if (ledger?.account.reference !== reference) throw new ApiError(409, "Could not confirm this sandbox account link.");
  return ledger;
}

const movementErrors: Record<string, { status: number; message: string }> = {
  PS001: { status: 400, message: "Enter a valid sandbox amount." },
  PS002: { status: 409, message: "Link an account in the sandbox admin console first." },
  PS003: { status: 409, message: "This reference is already linked to a different movement." },
  PS004: { status: 404, message: "That beneficiary is no longer available." },
  PS005: { status: 409, message: "There isn’t enough in your sandbox account for this disbursement." },
  PS006: { status: 409, message: "The sandbox balance cannot exceed ₦10,000,000." },
};

export async function postSandboxMovement(account: Account, input: SandboxDepositInput, beneficiaryId: string | null) {
  requireSandboxAccess(account);
  const { error } = await createSupabaseServiceClient().rpc("post_monnify_sandbox_entry", {
    p_user_id: account.id,
    p_id: input.id,
    p_amount_minor: input.amountMinor,
    p_beneficiary_id: beneficiaryId,
  });
  if (error) {
    const rejection = movementErrors[error.code];
    if (rejection) throw new ApiError(rejection.status, rejection.message, error.code);
    throw new ApiError(503, "Could not confirm the sandbox movement. Retry with the same details.");
  }
  const ledger = await readLedger(account.id);
  if (!ledger) throw new ApiError(503, "Could not load the updated sandbox balance.");
  return ledger;
}
