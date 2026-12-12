import type { Bank, BankLookup } from "@paysplit/contracts/beneficiaries";
import { z } from "zod";

import { ApiError } from "../../middleware/api-errors.js";
import { monnifyFetch } from "./proxy.js";
import { loginToMonnifySandbox, sandboxOrigin } from "./sandbox.js";

/**
 * Bank list and account-name lookup through Monnify, the same provider that pays beneficiaries, so
 * any account a customer verifies here is one Monnify can pay. Calls go through MONNIFY_PROXY_URL
 * when it is set, like every other Monnify call.
 */
type Envelope = { requestSuccessful?: boolean; responseMessage?: string; responseBody?: unknown };

const name = z.string().trim().min(1).max(160);
const bankListSchema = z.array(z.object({ code: z.string(), name }).passthrough());
const accountSchema = z.object({ accountNumber: z.string(), accountName: name, bankCode: z.string().optional() });

const bankListTtlMs = 6 * 60 * 60 * 1000;
let cachedBanks: { banks: Bank[]; expiresAt: number } | null = null;

async function getMonnify(path: string): Promise<{ status: number; body: Envelope | null }> {
  const signal = AbortSignal.timeout(8000);
  const authorization = await loginToMonnifySandbox(signal);
  try {
    const response = await monnifyFetch(new URL(path, sandboxOrigin), {
      method: "GET", headers: { Authorization: authorization }, redirect: "error", signal,
    });
    return { status: response.status, body: await response.json().catch(() => null) as Envelope | null };
  } catch {
    throw new ApiError(502, "Monnify did not respond to the bank lookup. Try again shortly.");
  }
}

/** Monnify's Nigerian banks, cached for a few hours since the list rarely changes. */
export async function listNigerianBanks(): Promise<Bank[]> {
  if (cachedBanks && cachedBanks.expiresAt > Date.now()) return cachedBanks.banks;
  const { status, body } = await getMonnify("/api/v1/banks");
  const list = bankListSchema.safeParse(body?.responseBody);
  if (status !== 200 || !body?.requestSuccessful || !list.success) {
    throw new ApiError(502, "Could not load supported banks. Try again shortly.");
  }
  const banks = new Map<string, Bank>();
  for (const bank of list.data) {
    if (/^[0-9]{2,12}$/.test(bank.code) && !banks.has(bank.code)) banks.set(bank.code, { code: bank.code, name: bank.name });
  }
  const sorted = [...banks.values()].sort((first, second) => first.name.localeCompare(second.name, "en-NG"));
  cachedBanks = { banks: sorted, expiresAt: Date.now() + bankListTtlMs };
  return sorted;
}

export function clearBankListCache() {
  cachedBanks = null;
}

/** Name enquiry with Monnify's v2 endpoint (v1 is retired). */
export async function resolveNigerianAccount(input: BankLookup) {
  const bank = (await listNigerianBanks()).find(({ code }) => code === input.bankCode);
  if (!bank) throw new ApiError(422, "Select a supported bank.", "BANK_ACCOUNT_UNVERIFIED");

  const query = new URLSearchParams({ accountNumber: input.accountNumber, bankCode: bank.code });
  const { status, body } = await getMonnify(`/api/v2/disbursements/account/validate?${query}`);
  const account = accountSchema.safeParse(body?.responseBody);
  if (status === 200 && body?.requestSuccessful && account.success && account.data.accountNumber === input.accountNumber) {
    return { bankName: bank.name, accountName: account.data.accountName };
  }
  if (status >= 400 && status < 500) {
    throw new ApiError(422, "Monnify could not verify this account. Check the bank and account number.", "BANK_ACCOUNT_UNVERIFIED");
  }
  throw new ApiError(502, "Monnify could not confirm the account details. Try again shortly.");
}
