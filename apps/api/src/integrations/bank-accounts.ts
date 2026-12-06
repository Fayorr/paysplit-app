import type { BankLookup } from "@paysplit/contracts/beneficiaries";

import { ApiError } from "../middleware/api-errors.js";
import * as kora from "./kora/bank-accounts.js";
import * as paystack from "./paystack/bank-accounts.js";

function bankLookupProvider() {
  const configured = process.env.BANK_LOOKUP_PROVIDER?.trim();
  if (configured === "paystack") return paystack;
  if (configured === "kora") return kora;
  if (configured) {
    throw new ApiError(503, "Bank lookup is unavailable until the payments sandbox is configured.", "BANK_LOOKUP_UNAVAILABLE");
  }

  if (!process.env.PAYSTACK_TEST_SECRET_KEY?.trim() && process.env.KORA_TEST_SECRET_KEY?.trim()) {
    return kora;
  }
  return paystack;
}

export function listNigerianBanks() {
  return bankLookupProvider().listNigerianBanks();
}

export function resolveNigerianAccount(input: BankLookup) {
  return bankLookupProvider().resolveNigerianAccount(input);
}
