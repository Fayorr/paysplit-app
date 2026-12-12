import type { BeneficiaryTransfer, TransferStatus } from "@paysplit/contracts/monnify-sandbox";

import { isInsufficientBalance } from "../../integrations/flutterwave/transfers.js";
import {
  activePayoutProvider, providerForReference, type PayoutProvider, type ProviderTransferOutcome,
} from "../../integrations/payouts/providers.js";
import { createSupabaseServiceClient } from "../../lib/supabase-service-client.js";
import { ApiError } from "../../middleware/api-errors.js";
import { recordAudit } from "../audit/audit.service.js";
import { notifyTransferOutcome } from "../notifications/notification.service.js";
import { formatMinor } from "../statements/money.js";

type Client = ReturnType<typeof createSupabaseServiceClient>;
type TransferRow = {
  id: string; user_id: string; beneficiary_id: string; beneficiary_name: string; bank_code: string; bank_name: string;
  account_number: string; amount_minor: number; status: TransferStatus; attempts: number; provider: string;
  provider_reference: string | null; provider_transfer_id: string | null; provider_status: string | null;
  last_error: string | null; created_at: string; updated_at: string; settled_at: string | null;
};
type AttemptRow = { transfer_id: string; attempt: number; reference: string; status: "sent" | "uncertain" | "successful" | "failed" };

const transferColumns = "id, user_id, beneficiary_id, beneficiary_name, bank_code, bank_name, account_number, amount_minor, status, attempts, provider, provider_reference, provider_transfer_id, provider_status, last_error, created_at, updated_at, settled_at";
const maxAttempts = 5;

export function attemptReference(transferId: string, attempt: number, provider: PayoutProvider = activePayoutProvider()) {
  return provider.reference(`PS_${transferId.replaceAll("-", "")}_A${attempt}`);
}

export function toTransfer(row: TransferRow): BeneficiaryTransfer {
  return {
    id: row.id, beneficiaryId: row.beneficiary_id, beneficiaryName: row.beneficiary_name, bankName: row.bank_name,
    accountLastFour: row.account_number.slice(-4), amountMinor: Number(row.amount_minor), status: row.status,
    // The rail is read from the latest attempt's reference; a transfer not yet sent goes to the active rail.
    attempts: row.attempts,
    provider: (row.provider_reference ? providerForReference(row.provider_reference) : activePayoutProvider()).id, providerReference: row.provider_reference,
    providerStatus: row.provider_status, lastError: row.last_error, createdAt: row.created_at,
    updatedAt: row.updated_at, settledAt: row.settled_at,
    canRetry: row.status === "failed" && row.attempts < maxAttempts, canReturn: row.status === "failed",
  };
}

async function loadTransfer(client: Client, id: string, userId?: string) {
  const query = client.from("beneficiary_transfers").select(transferColumns).eq("id", id);
  if (userId) query.eq("user_id", userId);
  const { data, error } = await query.maybeSingle<TransferRow>();
  if (error) throw new ApiError(503, "Could not load the transfer.");
  return data;
}

async function latestAttempt(client: Client, transferId: string) {
  const { data, error } = await client.from("beneficiary_transfer_attempts").select("transfer_id, attempt, reference, status")
    .eq("transfer_id", transferId).order("attempt", { ascending: false }).limit(1).maybeSingle<AttemptRow>();
  if (error) throw new ApiError(503, "Could not load the transfer attempts.");
  return data;
}

async function updateTransfer(client: Client, id: string, values: Partial<TransferRow>) {
  const { error } = await client.from("beneficiary_transfers").update({ ...values, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) throw new ApiError(503, "Could not update the transfer status.");
}

async function updateAttempt(client: Client, attempt: AttemptRow, status: AttemptRow["status"], outcome: ProviderTransferOutcome) {
  await client.from("beneficiary_transfer_attempts").update({
    status, provider_status: outcome.providerStatus, detail: outcome.detail, updated_at: new Date().toISOString(),
  }).eq("transfer_id", attempt.transfer_id).eq("attempt", attempt.attempt);
}

async function settle(client: Client, transfer: TransferRow, outcome: "successful" | "failed" | "reversed",
  providerStatus: string | null, detail: string | null) {
  const { error } = await client.rpc("settle_beneficiary_transfer", {
    p_transfer_id: transfer.id, p_outcome: outcome, p_provider_status: providerStatus, p_detail: detail,
  });
  if (error) throw new ApiError(503, "Could not record the transfer outcome.");
}

/** Applies a provider answer for the latest attempt. Only a definite answer changes money or status. */
async function applyOutcome(client: Client, transfer: TransferRow, attempt: AttemptRow, outcome: ProviderTransferOutcome) {
  if (outcome.kind === "successful") {
    await updateAttempt(client, attempt, "successful", outcome);
    if (outcome.providerId) await updateTransfer(client, transfer.id, { provider_transfer_id: outcome.providerId });
    await settle(client, transfer, "successful", outcome.providerStatus, null);
    await recordAudit({ actorId: null, userId: transfer.user_id, action: "payout.successful", targetId: transfer.id,
      detail: { reference: attempt.reference, amountMinor: Number(transfer.amount_minor) } });
    await notifyTransferOutcome(transfer.user_id, transfer.id, "successful");
  } else if (outcome.kind === "failed") {
    await updateAttempt(client, attempt, "failed", outcome);
    await settle(client, transfer, "failed", outcome.providerStatus, outcome.detail ?? "The provider declined this transfer.");
    await recordAudit({ actorId: null, userId: transfer.user_id, action: "payout.failed", targetId: transfer.id,
      detail: { reference: attempt.reference, reason: outcome.detail } });
    await notifyTransferOutcome(transfer.user_id, transfer.id, "failed");
  } else if (outcome.kind === "processing") {
    await updateAttempt(client, attempt, "sent", outcome);
    await updateTransfer(client, transfer.id, {
      status: transfer.status === "retrying" ? "retrying" : "processing",
      provider_status: outcome.providerStatus, provider_transfer_id: outcome.providerId,
      // A transfer held for the provider's own approval (Monnify OTP) says why it is waiting.
      last_error: outcome.providerStatus === "PENDING_AUTHORIZATION" ? outcome.detail : null,
    });
  } else {
    // Uncertain: never shown as failed and never retried with a new reference until looked up.
    await updateAttempt(client, attempt, "uncertain", outcome);
    await updateTransfer(client, transfer.id, {
      status: transfer.status === "retrying" ? "retrying" : "processing", last_error: outcome.detail,
    });
  }
}

async function sendAttempt(client: Client, transfer: TransferRow, attempt: AttemptRow) {
  const outcome = await providerForReference(attempt.reference).sendTransfer({
    reference: attempt.reference, bankCode: transfer.bank_code, accountNumber: transfer.account_number,
    accountName: transfer.beneficiary_name,
    amountMinor: Number(transfer.amount_minor), narration: `PaySplit payout to ${transfer.beneficiary_name}`,
  });
  await applyOutcome(client, transfer, attempt, outcome);
}

export function waitingForFundsMessage(availableMinor: number, amountMinor: number, label = "Flutterwave") {
  return `Waiting for funds: the ${label} payout balance is ${formatMinor(availableMinor)}, below this ${formatMinor(amountMinor)} transfer. `
    + "It is sent automatically once the balance is topped up.";
}

/**
 * Checks the payout balance before money is asked to move, so an empty sandbox wallet holds the transfer
 * instead of burning an attempt on a certain failure. Returns the reason to wait, or null to send.
 */
async function waitForFunds(provider: PayoutProvider, amountMinor: number) {
  if (provider.ignoresBalance()) return null;
  const available = await provider.availableBalanceMinor();
  return available !== null && available < amountMinor ? waitingForFundsMessage(available, amountMinor, provider.label) : null;
}

async function holdForFunds(client: Client, transfer: TransferRow, reason: string) {
  if (transfer.last_error !== reason) await updateTransfer(client, transfer.id, { last_error: reason });
}

/** Opens a new attempt. The (transfer, attempt) primary key makes concurrent callers race safely. */
async function openAttempt(client: Client, transfer: TransferRow, status: "processing" | "retrying") {
  const number = transfer.attempts + 1;
  // New attempts always use the active rail, so a failed transfer can be retried on another provider.
  const attempt: AttemptRow = { transfer_id: transfer.id, attempt: number, reference: attemptReference(transfer.id, number), status: "sent" };
  const { error } = await client.from("beneficiary_transfer_attempts").insert({ ...attempt });
  if (error?.code === "23505") return null;
  if (error) throw new ApiError(503, "Could not start the transfer attempt.");
  await updateTransfer(client, transfer.id, {
    status, attempts: number, provider_reference: attempt.reference, last_error: null,
  });
  return attempt;
}

/** Sends a new transfer or reconciles an open one. Safe to call repeatedly. */
export async function processTransfer(transferId: string) {
  const client = createSupabaseServiceClient();
  const transfer = await loadTransfer(client, transferId);
  if (!transfer || !["pending", "processing", "retrying"].includes(transfer.status)) return;

  const attempt = await latestAttempt(client, transfer.id);
  // An open attempt stays with the provider it was sent to; a first attempt goes to the active rail.
  const provider = attempt ? providerForReference(attempt.reference) : activePayoutProvider();
  if (!provider.isConfigured()) {
    const waiting = `Waiting for the payout provider (${provider.label}) to be configured.`;
    if (transfer.last_error !== waiting) await updateTransfer(client, transfer.id, { last_error: waiting });
    return;
  }

  if (!attempt) {
    const waiting = await waitForFunds(provider, Number(transfer.amount_minor));
    if (waiting) return holdForFunds(client, transfer, waiting);
    const opened = await openAttempt(client, transfer, "processing");
    if (opened) await sendAttempt(client, { ...transfer, attempts: opened.attempt, status: "processing" }, opened);
    return;
  }

  // Reconcile before any resend: the provider may have created the transfer even if we timed out.
  const found = await provider.findTransfer(attempt.reference);
  if (found === null) {
    // The provider has no record of this reference, so resending the same reference cannot pay twice.
    const waiting = await waitForFunds(provider, Number(transfer.amount_minor));
    if (waiting) return holdForFunds(client, transfer, waiting);
    await sendAttempt(client, transfer, attempt);
  } else {
    await applyOutcome(client, transfer, attempt, found);
  }
}

export async function processUserTransfers(userId: string) {
  const { data, error } = await createSupabaseServiceClient().from("beneficiary_transfers").select("id")
    .eq("user_id", userId).in("status", ["pending", "processing", "retrying"]).order("created_at").limit(20);
  if (error) return;
  for (const { id } of data) {
    await processTransfer(id).catch((caught) => console.error("Payout processing failed", { transferId: id, error: String(caught) }));
  }
}

/**
 * Transfers the provider failed only for lack of payout balance are retried by themselves once the
 * balance covers them, so topping up the sandbox wallet is enough to deliver them.
 */
async function retryUnfundedTransfers() {
  const client = createSupabaseServiceClient();
  const { data, error } = await client.from("beneficiary_transfers").select(transferColumns)
    .eq("status", "failed").lt("attempts", maxAttempts).order("updated_at").limit(20).returns<TransferRow[]>();
  if (error || !data.length) return 0;
  const unfunded = data.filter((transfer) => isInsufficientBalance(transfer.last_error));
  if (!unfunded.length) return 0;
  // Retries go to the active rail. Null means its balance does not gate sending or could not be read.
  const provider = activePayoutProvider();
  if (!provider.isConfigured()) return 0;
  let available = provider.ignoresBalance() ? null : await provider.availableBalanceMinor();
  if (available === null && !provider.ignoresBalance()) return 0;
  let retried = 0;
  for (const transfer of unfunded) {
    if (available !== null && available < Number(transfer.amount_minor)) continue;
    try {
      await retryFailed(client, transfer, null);
      if (available !== null) available -= Number(transfer.amount_minor);
      retried += 1;
    } catch (caught) {
      if (!(caught instanceof ApiError)) console.error("Automatic payout retry failed", { transferId: transfer.id, error: String(caught) });
    }
  }
  return retried;
}

/** Reconciles every open transfer. Called by the scheduler and the in-process timer. */
export async function reconcileOpenTransfers() {
  const { data, error } = await createSupabaseServiceClient().from("beneficiary_transfers").select("id")
    .in("status", ["pending", "processing", "retrying"]).order("updated_at").limit(100);
  if (error) throw new ApiError(503, "Could not load the open transfers.");
  for (const { id } of data) {
    await processTransfer(id).catch((caught) => console.error("Payout reconciliation failed", { transferId: id, error: String(caught) }));
  }
  const retried = await retryUnfundedTransfers().catch((caught) => {
    console.error("Automatic payout retries failed", { error: String(caught) });
    return 0;
  });
  return { checked: data.length, retried };
}

export async function listTransfers(userId: string) {
  await processUserTransfers(userId);
  const { data, error } = await createSupabaseServiceClient().from("beneficiary_transfers").select(transferColumns)
    .eq("user_id", userId).order("created_at", { ascending: false }).limit(100).returns<TransferRow[]>();
  if (error) throw new ApiError(503, "Could not load your transfers.");
  return data.map(toTransfer);
}

export async function getTransfer(userId: string, id: string) {
  const client = createSupabaseServiceClient();
  const row = await loadTransfer(client, id, userId);
  if (!row) throw new ApiError(404, "That transfer was not found.");
  const { data: attempts } = await client.from("beneficiary_transfer_attempts")
    .select("attempt, reference, status, provider_status, detail, created_at, updated_at")
    .eq("transfer_id", id).order("attempt");
  return { ...toTransfer(row), history: (attempts ?? []).map((attempt) => ({
    attempt: attempt.attempt, reference: attempt.reference, status: attempt.status, providerStatus: attempt.provider_status,
    detail: attempt.detail, createdAt: attempt.created_at, updatedAt: attempt.updated_at,
  })) };
}

export async function retryTransfer(userId: string, id: string, actorId: string) {
  const client = createSupabaseServiceClient();
  const transfer = await loadTransfer(client, id, userId);
  if (!transfer) throw new ApiError(404, "That transfer was not found.");
  if (transfer.status !== "failed") throw new ApiError(409, "Only a failed transfer can be retried.", "TRANSFER_NOT_FAILED");
  if (transfer.attempts >= maxAttempts) throw new ApiError(409, "This transfer has reached its retry limit. Return it to your salary account.");
  await retryFailed(client, transfer, actorId);
  return getTransfer(userId, id);
}

/** Sends a new attempt for a failed transfer, once the provider confirms the last one failed. */
async function retryFailed(client: Client, transfer: TransferRow, actorId: string | null) {
  const id = transfer.id;
  // The last attempt must be confirmed failed at the provider before a new reference is used.
  const attempt = await latestAttempt(client, id);
  if (attempt) {
    const found = await providerForReference(attempt.reference).findTransfer(attempt.reference);
    if (found?.kind === "successful") {
      await applyOutcome(client, { ...transfer, status: "processing" }, attempt, found);
      return;
    }
    if (found === null || found.kind === "uncertain" || found.kind === "processing") {
      throw new ApiError(409, "The last attempt has not been confirmed as failed yet. Try again shortly.", "TRANSFER_UNCONFIRMED");
    }
  }

  const provider = activePayoutProvider();
  if (!provider.isConfigured()) throw new ApiError(503, `The payout provider (${provider.label}) is not configured.`);
  const available = provider.ignoresBalance() ? null : await provider.availableBalanceMinor();
  if (available !== null && available < Number(transfer.amount_minor)) {
    throw new ApiError(409, `The ${provider.label} payout balance is ${formatMinor(available)}, below this ${formatMinor(Number(transfer.amount_minor))} transfer. `
      + "This transfer is retried automatically once the balance is topped up.", "PAYOUT_BALANCE_LOW");
  }

  const opened = await openAttempt(client, transfer, "retrying");
  if (!opened) throw new ApiError(409, "A retry is already in progress.");
  await recordAudit({ actorId, userId: transfer.user_id, action: actorId ? "payout.retry" : "payout.auto_retry", targetId: id,
    detail: { attempt: opened.attempt, reference: opened.reference } });
  await sendAttempt(client, { ...transfer, attempts: opened.attempt, status: "retrying" }, opened);
}

export async function returnTransferToSalary(userId: string, id: string, actorId: string) {
  const client = createSupabaseServiceClient();
  const transfer = await loadTransfer(client, id, userId);
  if (!transfer) throw new ApiError(404, "That transfer was not found.");
  if (transfer.status !== "failed") throw new ApiError(409, "Only a failed transfer can be returned to the salary account.");
  await settle(client, transfer, "reversed", transfer.provider_status, transfer.last_error);
  await recordAudit({ actorId, userId, action: "payout.reversed", targetId: id, detail: { amountMinor: Number(transfer.amount_minor) } });
  return getTransfer(userId, id);
}

/** Current status of each beneficiary transfer a split started, keyed by movement id. */
export async function transferStatusesFor(result: { movementIds?: Record<string, string> }) {
  const ids = Object.entries(result.movementIds ?? {}).filter(([key]) => key.startsWith("beneficiary:")).map(([, id]) => id);
  if (!ids.length) return {};
  const { data } = await createSupabaseServiceClient().from("beneficiary_transfers").select("id, status").in("id", ids);
  return Object.fromEntries((data ?? []).map((row) => [row.id as string, row.status as TransferStatus]));
}
