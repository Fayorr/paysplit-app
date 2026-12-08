import { paystackSandboxAccount, type Bank, type BankLookup } from "@paysplit/contracts/beneficiaries";
import { z } from "zod";

import { ApiError } from "../../middleware/api-errors.js";
import { isSandboxEnabled } from "../../middleware/sandbox-access.js";
import { getPaystack } from "./client.js";

const name = z.string().trim().min(1).max(160);
const bankList = z.object({
  status: z.literal(true),
  data: z.array(z.object({
    code: z.string(),
    name,
    active: z.boolean(),
    is_deleted: z.boolean(),
    type: z.string(),
  })),
  meta: z.object({ next: z.string().nullish() }).optional(),
});
const accountResult = z.object({
  status: z.literal(true),
  data: z.object({
    account_number: z.string(),
    account_name: name,
  }),
});

function useSampleBank() {
  return isSandboxEnabled() && !process.env.PAYSTACK_TEST_SECRET_KEY?.trim();
}

export async function listNigerianBanks(): Promise<Bank[]> {
  if (useSampleBank()) return [paystackSandboxAccount.bank];

  const query = new URLSearchParams({ country: "nigeria", currency: "NGN", use_cursor: "true", perPage: "100" });
  const banks = new Map<string, Bank>();
  const visitedCursors = new Set<string>();
  const signal = AbortSignal.timeout(5000);

  for (;;) {
    const response = await getPaystack("/bank", query, signal);
    const result = bankList.safeParse(response.payload);
    if (response.status !== 200 || !result.success) {
      throw new ApiError(502, "Could not load supported banks. Try again shortly.");
    }

    for (const { code, name, active, is_deleted, type } of result.data.data) {
      if (active && !is_deleted && type === "nuban" && /^[0-9]{2,12}$/.test(code) && !banks.has(code)) {
        banks.set(code, { code, name });
      }
    }

    const next = result.data.meta?.next;
    if (!next) break;
    if (visitedCursors.has(next)) {
      throw new ApiError(502, "Could not load supported banks. Try again shortly.");
    }
    visitedCursors.add(next);
    query.set("next", next);
  }

  // Paystack resolves this synthetic bank in Test Mode but omits it from the country catalogue.
  banks.set(paystackSandboxAccount.bank.code, paystackSandboxAccount.bank);
  return [...banks.values()].sort((first, second) => first.name.localeCompare(second.name, "en-NG"));
}

export async function resolveNigerianAccount(input: BankLookup) {
  if (useSampleBank()) {
    if (input.bankCode !== paystackSandboxAccount.bank.code || input.accountNumber !== paystackSandboxAccount.accountNumber) {
      throw new ApiError(422, "Use the Paystack Test Bank sample account.", "BANK_ACCOUNT_UNVERIFIED");
    }
    return { bankName: paystackSandboxAccount.bank.name, accountName: "Paystack Test Recipient" };
  }

  const banks = await listNigerianBanks();
  const bank = banks.find(({ code }) => code === input.bankCode);
  if (!bank) {
    throw new ApiError(422, "Select a supported bank.", "BANK_ACCOUNT_UNVERIFIED");
  }

  const query = new URLSearchParams({ account_number: input.accountNumber, bank_code: bank.code });
  const response = await getPaystack("/bank/resolve", query);
  if (response.status === 429) {
    throw new ApiError(429, "Paystack’s lookup limit was reached. Try again later or choose Paystack Test Bank for a sample account.", "BANK_LOOKUP_RATE_LIMITED");
  }
  if ([400, 404, 422].includes(response.status)) {
    throw new ApiError(422, "Paystack could not verify this account. Check the bank and account number.", "BANK_ACCOUNT_UNVERIFIED");
  }

  const result = accountResult.safeParse(response.payload);
  if (response.status !== 200 || !result.success || result.data.data.account_number !== input.accountNumber) {
    throw new ApiError(502, "Paystack could not confirm the account details. Try again shortly.");
  }

  return { bankName: bank.name, accountName: result.data.data.account_name };
}
