import { z } from "zod";

import type { PayoutProvider, ProviderTransferOutcome, TransferInstruction } from "../payouts/types.js";
import { monnifyFetch } from "./proxy.js";
import { loginToMonnifySandbox, sandboxOrigin } from "./sandbox.js";

/**
 * Monnify Disbursements (sandbox) as a payout rail. Before it can pay out, the Monnify account needs
 * Disbursements enabled (Settings > Preferences, reviewed by Monnify) and, for automatic splits, the
 * per-transfer emailed OTP switched off by Monnify support. Until then Monnify answers
 * PENDING_AUTHORIZATION and the transfer waits, never shown as paid.
 *
 * Env: MONNIFY_TEST_API_KEY, MONNIFY_TEST_SECRET_KEY (shared with collections) and
 * MONNIFY_TEST_WALLET_ACCOUNT_NUMBER, the disbursement wallet's account number on the Monnify dashboard.
 */

type Envelope = { requestSuccessful?: boolean; responseMessage?: string; responseCode?: string; responseBody?: unknown };

const transferSchema = z.object({
  reference: z.string(),
  status: z.string(),
  transactionReference: z.string().nullish(),
  transactionDescription: z.string().nullish(),
});
const balanceSchema = z.object({ availableBalance: z.coerce.number() });
const accountSchema = z.object({ accountName: z.string().trim().min(1) });

const pendingAuthorization = "Waiting for Monnify OTP approval: Monnify holds this transfer until the emailed OTP is entered. "
  + "Ask Monnify support to switch off two-factor approval for disbursements so splits pay out automatically.";

/** Every Monnify payout reference carries this prefix, so it is never confused with another rail's. */
export const monnifyPrefix = "MNFYD_";

export function monnifyWalletAccount() {
  const account = process.env.MONNIFY_TEST_WALLET_ACCOUNT_NUMBER?.trim();
  return account && /^\d{10}$/.test(account) ? account : null;
}

function monnifyKeysPresent() {
  const apiKey = process.env.MONNIFY_TEST_API_KEY?.trim();
  // Test keys only. A live key must never move money from this sandbox build.
  return Boolean(apiKey && /^MK_TEST_[A-Z0-9]+$/i.test(apiKey) && process.env.MONNIFY_TEST_SECRET_KEY?.trim());
}

/** Paystack's sandbox-only bank. Its sample accounts exist only inside Paystack test mode. */
export const paystackTestBankCode = "001";

export const paystackTestBankMessage = "Monnify cannot pay a Paystack Test Bank account: it only exists in Paystack test mode. "
  + "Set MONNIFY_SANDBOX_DESTINATION on the API to <bankCode>:<accountNumber> of a real Nigerian bank account "
  + "(in the Monnify sandbox no money moves), or save the beneficiary with a real bank account.";

/**
 * Optional fixed sandbox destination, "<bankCode>:<accountNumber>", for when the saved beneficiary
 * (verified through Paystack test mode) cannot be resolved by Monnify's sandbox. Null means the
 * saved account is a Paystack Test Bank sample that Monnify can never resolve.
 */
export function monnifyDestination(bankCode: string, accountNumber: string) {
  const match = /^(\d{3,6}):(\d{10})$/.exec(process.env.MONNIFY_SANDBOX_DESTINATION?.trim() ?? "");
  if (match) return { bankCode: match[1], accountNumber: match[2] };
  return bankCode === paystackTestBankCode ? null : { bankCode, accountNumber };
}

export function classifyMonnifyStatus(status: string, providerId: string | null, detail: string | null): ProviderTransferOutcome {
  const upper = status.toUpperCase();
  if (upper === "SUCCESS" || upper === "COMPLETED") return { kind: "successful", providerStatus: upper, providerId, detail };
  if (upper === "FAILED" || upper === "REVERSED" || upper === "EXPIRED") {
    return { kind: "failed", providerStatus: upper, providerId, detail: detail ?? `Monnify marked the transfer ${upper.toLowerCase()}.` };
  }
  if (upper === "PENDING_AUTHORIZATION" || upper === "OTP_EMAIL_DISPATCH_FAILED") {
    return { kind: "processing", providerStatus: "PENDING_AUTHORIZATION", providerId, detail: pendingAuthorization };
  }
  return { kind: "processing", providerStatus: upper, providerId, detail };
}

async function call(path: string, init: RequestInit, timeoutMs: number) {
  const signal = AbortSignal.timeout(timeoutMs);
  const authorization = await loginToMonnifySandbox(signal);
  const response = await monnifyFetch(new URL(path, sandboxOrigin), {
    ...init,
    headers: { Authorization: authorization, "Content-Type": "application/json" },
    redirect: "error",
    signal,
  });
  return { status: response.status, body: await response.json().catch(() => null) as Envelope | null };
}

function uncertain(detail: string): ProviderTransferOutcome {
  return { kind: "uncertain", providerStatus: null, providerId: null, detail };
}

async function availableBalanceMinor(): Promise<number | null> {
  const account = monnifyWalletAccount();
  if (!account) return null;
  try {
    const result = await call(`/api/v2/disbursements/wallet-balance?accountNumber=${account}`, { method: "GET" }, 8000);
    const balance = balanceSchema.safeParse(result.body?.responseBody);
    return result.status === 200 && balance.success ? Math.round(balance.data.availableBalance * 100) : null;
  } catch {
    return null;
  }
}

async function findTransfer(reference: string): Promise<ProviderTransferOutcome | null> {
  try {
    const result = await call(`/api/v2/disbursements/single/summary?reference=${encodeURIComponent(reference)}`, { method: "GET" }, 8000);
    const transfer = transferSchema.safeParse(result.body?.responseBody);
    if (result.body?.requestSuccessful && transfer.success && transfer.data.reference === reference) {
      return classifyMonnifyStatus(transfer.data.status, transfer.data.transactionReference ?? null, transfer.data.transactionDescription ?? null);
    }
    // Monnify answers an unknown reference with a 4xx "not found" message.
    if (result.status >= 400 && result.status < 500 && /not (be )?found|could not find|does not exist|no (record|transfer)/i.test(result.body?.responseMessage ?? "")) {
      return null;
    }
    return uncertain("Monnify could not confirm the transfer status.");
  } catch {
    return uncertain("Monnify did not respond to the status check.");
  }
}

/** Name enquiry: Monnify requires the destination account name to match the bank's record. */
async function resolveAccountName(bankCode: string, accountNumber: string) {
  const result = await call(`/api/v2/disbursements/account/validate?accountNumber=${accountNumber}&bankCode=${bankCode}`, { method: "GET" }, 8000);
  const account = accountSchema.safeParse(result.body?.responseBody);
  if (result.body?.requestSuccessful && account.success) return { name: account.data.accountName };
  return { error: result.body?.responseMessage ?? "Monnify could not resolve the destination account." };
}

async function sendTransfer(instruction: TransferInstruction): Promise<ProviderTransferOutcome> {
  const source = monnifyWalletAccount();
  if (!source) return uncertain("Monnify payouts need MONNIFY_TEST_WALLET_ACCOUNT_NUMBER.");
  const destination = monnifyDestination(instruction.bankCode, instruction.accountNumber);
  // Nothing is sent, so this is a definite failure the customer can retry once the destination is set.
  if (!destination) return { kind: "failed", providerStatus: "REJECTED", providerId: null, detail: paystackTestBankMessage };
  try {
    const resolved = await resolveAccountName(destination.bankCode, destination.accountNumber);
    // Nothing was created at Monnify, so a definite refusal here is a safe failure.
    if ("error" in resolved) return { kind: "failed", providerStatus: "REJECTED", providerId: null, detail: resolved.error ?? null };

    const result = await call("/api/v2/disbursements/single", {
      method: "POST",
      body: JSON.stringify({
        amount: instruction.amountMinor / 100,
        reference: instruction.reference,
        narration: instruction.narration.slice(0, 100),
        destinationBankCode: destination.bankCode,
        destinationAccountNumber: destination.accountNumber,
        destinationAccountName: resolved.name,
        currency: "NGN",
        sourceAccountNumber: source,
        async: false,
      }),
    }, 15000);

    const transfer = transferSchema.safeParse(result.body?.responseBody);
    if (result.body?.requestSuccessful && transfer.success) {
      return classifyMonnifyStatus(transfer.data.status, transfer.data.transactionReference ?? null, transfer.data.transactionDescription ?? null);
    }
    // A 4xx answer means Monnify refused the instruction (insufficient balance, disbursements not enabled, ...).
    if (result.status >= 400 && result.status < 500) {
      return { kind: "failed", providerStatus: "REJECTED", providerId: null, detail: result.body?.responseMessage ?? "Monnify rejected the transfer." };
    }
    return uncertain(result.body?.responseMessage ?? "Monnify did not confirm the transfer.");
  } catch {
    return uncertain("Monnify did not respond in time.");
  }
}

export const monnifyProvider: PayoutProvider = {
  id: "monnify",
  label: "Monnify",
  isConfigured: () => monnifyKeysPresent() && monnifyWalletAccount() !== null,
  // Monnify references must be unique per merchant; the prefix keeps them apart from Flutterwave's.
  reference: (base) => `${monnifyPrefix}${base}`,
  sendTransfer,
  findTransfer,
  availableBalanceMinor,
  ignoresBalance: () => false,
};
