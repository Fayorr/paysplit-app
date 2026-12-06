import type { Bank, BankLookup } from "@paysplit/contracts/beneficiaries";
import { z } from "zod";

import { ApiError } from "../../middleware/api-errors.js";

const koraApi = "https://api.korapay.com/merchant/api/v1";
const name = z.string().trim().min(1).max(160);
const bankList = z.object({
  status: z.literal(true),
  data: z.array(z.object({ code: z.string().regex(/^[0-9]{2,12}$/), name })),
});
const accountResult = z.object({
  status: z.literal(true),
  data: z.object({
    bank_name: name,
    bank_code: z.string(),
    account_number: z.string(),
    account_name: name,
  }),
});

async function requestKora(path: string, body?: object) {
  const key = process.env.KORA_TEST_SECRET_KEY?.trim();
  if (!key?.startsWith("sk_test_")) {
    throw new ApiError(503, "Bank lookup is unavailable until the Kora sandbox is configured.", "BANK_LOOKUP_UNAVAILABLE");
  }

  try {
    const response = await fetch(`${koraApi}${path}`, {
      method: body ? "POST" : "GET",
      headers: { Authorization: `Bearer ${key}`, ...(body && { "Content-Type": "application/json" }) },
      body: body ? JSON.stringify(body) : undefined,
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    return { status: response.status, payload: await response.json() as unknown };
  } catch {
    throw new ApiError(502, "Kora did not respond to the bank lookup. Try again shortly.");
  }
}

export async function listNigerianBanks(): Promise<Bank[]> {
  const response = await requestKora("/misc/banks?countryCode=NG");
  const result = bankList.safeParse(response.payload);
  if (response.status !== 200 || !result.success) {
    throw new ApiError(502, "Could not load supported banks. Try again shortly.");
  }

  const uniqueBanks = new Map(result.data.data.map((bank) => [bank.code, bank]));
  return [...uniqueBanks.values()].sort((first, second) => first.name.localeCompare(second.name, "en-NG"));
}

export async function resolveNigerianAccount(input: BankLookup) {
  const response = await requestKora("/misc/banks/resolve", {
    bank: input.bankCode, account: input.accountNumber, currency: "NGN",
  });
  if ([400, 404, 422].includes(response.status)) {
    throw new ApiError(422, "Kora could not verify this account. Check the bank and account number.", "BANK_ACCOUNT_UNVERIFIED");
  }

  const result = accountResult.safeParse(response.payload);
  if (response.status !== 200 || !result.success ||
      result.data.data.bank_code !== input.bankCode || result.data.data.account_number !== input.accountNumber) {
    throw new ApiError(502, "Kora could not confirm the account details. Try again shortly.");
  }

  return { bankName: result.data.data.bank_name, accountName: result.data.data.account_name };
}
