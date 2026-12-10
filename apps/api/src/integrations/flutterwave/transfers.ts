import { z } from "zod";

const flutterwaveApi = "https://api.flutterwave.com/v3";

/** What a provider call tells PaySplit about one transfer attempt. */
export type ProviderTransferOutcome =
  | { kind: "successful"; providerStatus: string; providerId: string | null; detail: string | null }
  | { kind: "failed"; providerStatus: string; providerId: string | null; detail: string | null }
  | { kind: "processing"; providerStatus: string; providerId: string | null; detail: string | null }
  /** Timeout, outage or unreadable answer: the attempt must be looked up before anything is retried. */
  | { kind: "uncertain"; providerStatus: string | null; providerId: null; detail: string };

export type TransferInstruction = {
  reference: string;
  bankCode: string;
  accountNumber: string;
  amountMinor: number;
  narration: string;
};

const transferSchema = z.object({
  id: z.union([z.number(), z.string()]).transform(String),
  status: z.string(),
  reference: z.string(),
  complete_message: z.string().nullish(),
});

export function flutterwaveKey() {
  const key = process.env.FLUTTERWAVE_TEST_SECRET_KEY?.trim();
  // Test keys only. A live key must never move money from this sandbox build.
  return key && /^FLWSECK_TEST-\S+$/.test(key) ? key : null;
}

/**
 * Beneficiaries are verified with Paystack test-mode lookups, and Flutterwave's sandbox cannot resolve
 * those accounts. By default the sandbox therefore pays Flutterwave's documented test account while
 * PaySplit keeps the beneficiary's own details on the transfer and receipt. Set
 * FLUTTERWAVE_SANDBOX_DESTINATION=beneficiary to send to the beneficiary's account as saved.
 */
const sandboxTestAccount = { bankCode: "044", accountNumber: "0690000040" };

export function payoutDestination(bankCode: string, accountNumber: string) {
  return process.env.FLUTTERWAVE_SANDBOX_DESTINATION?.trim() === "beneficiary"
    ? { bankCode, accountNumber } : sandboxTestAccount;
}

/** References are plain by default. FLUTTERWAVE_SANDBOX_OUTCOME=success adds Flutterwave's mock-success suffix. */
export function providerReference(reference: string) {
  return process.env.FLUTTERWAVE_SANDBOX_OUTCOME?.trim() === "success" ? `${reference}_PMCKDU_1` : reference;
}

export function classifyStatus(status: string, providerId: string | null, detail: string | null): ProviderTransferOutcome {
  const upper = status.toUpperCase();
  if (upper === "SUCCESSFUL") return { kind: "successful", providerStatus: upper, providerId, detail };
  if (upper === "FAILED") return { kind: "failed", providerStatus: upper, providerId, detail };
  return { kind: "processing", providerStatus: upper, providerId, detail };
}

async function call(path: string, init: RequestInit, timeoutMs: number) {
  const key = flutterwaveKey();
  if (!key) return null;
  const response = await fetch(`${flutterwaveApi}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(timeoutMs),
  });
  return { status: response.status, body: await response.json().catch(() => null) as { status?: string; message?: string; data?: unknown } | null };
}

const balanceSchema = z.object({ available_balance: z.coerce.number() });

/**
 * The NGN amount Flutterwave can pay out right now, in kobo. Null when the balance cannot be read or
 * does not apply (mock-success mode), in which case callers send as usual and let Flutterwave answer.
 */
export async function availablePayoutBalanceMinor(): Promise<number | null> {
  // Mock-success references are simulated by Flutterwave, so the balance does not gate them.
  if (process.env.FLUTTERWAVE_SANDBOX_OUTCOME?.trim() === "success") return null;
  try {
    const result = await call("/balances/NGN", { method: "GET" }, 8000);
    const balance = balanceSchema.safeParse(result?.body?.data);
    if (!result || result.status !== 200 || !balance.success) return null;
    return Math.round(balance.data.available_balance * 100);
  } catch {
    return null;
  }
}

/** True when Flutterwave failed a transfer only because the payout balance was too low. */
export function isInsufficientBalance(detail: string | null | undefined) {
  return /insufficient (funds|balance)/i.test(detail ?? "");
}

/** Looks up an attempt by its idempotency reference. Null means Flutterwave has no record of it. */
export async function findTransfer(reference: string): Promise<ProviderTransferOutcome | null> {
  try {
    const result = await call(`/transfers?reference=${encodeURIComponent(reference)}`, { method: "GET" }, 8000);
    if (!result) return { kind: "uncertain", providerStatus: null, providerId: null, detail: "Payout provider is not configured." };
    const list = z.array(transferSchema).safeParse(result.body?.data);
    if (result.status !== 200 || !list.success) {
      return { kind: "uncertain", providerStatus: null, providerId: null, detail: "Flutterwave could not confirm the transfer status." };
    }
    const match = list.data.find((transfer) => transfer.reference === reference);
    return match ? classifyStatus(match.status, match.id, match.complete_message ?? null) : null;
  } catch {
    return { kind: "uncertain", providerStatus: null, providerId: null, detail: "Flutterwave did not respond to the status check." };
  }
}

/** Sends one attempt. Flutterwave treats a repeated reference as the same transfer, never a second payment. */
export async function sendTransfer(instruction: TransferInstruction): Promise<ProviderTransferOutcome> {
  const destination = payoutDestination(instruction.bankCode, instruction.accountNumber);
  try {
    const result = await call("/transfers", {
      method: "POST",
      body: JSON.stringify({
        account_bank: destination.bankCode,
        account_number: destination.accountNumber,
        amount: instruction.amountMinor / 100,
        currency: "NGN",
        debit_currency: "NGN",
        narration: instruction.narration.slice(0, 100),
        reference: instruction.reference,
      }),
    }, 12000);
    if (!result) return { kind: "uncertain", providerStatus: null, providerId: null, detail: "Payout provider is not configured." };

    const transfer = transferSchema.safeParse(result.body?.data);
    if (result.body?.status === "success" && transfer.success) {
      return classifyStatus(transfer.data.status, transfer.data.id, transfer.data.complete_message ?? null);
    }
    // A 4xx validation answer means Flutterwave refused the instruction, so nothing was created.
    if (result.status >= 400 && result.status < 500 && !/timeout/i.test(result.body?.message ?? "")) {
      return { kind: "failed", providerStatus: "REJECTED", providerId: null, detail: result.body?.message ?? "Flutterwave rejected the transfer." };
    }
    return { kind: "uncertain", providerStatus: null, providerId: null, detail: result.body?.message ?? "Flutterwave did not confirm the transfer." };
  } catch {
    return { kind: "uncertain", providerStatus: null, providerId: null, detail: "Flutterwave did not respond in time." };
  }
}
