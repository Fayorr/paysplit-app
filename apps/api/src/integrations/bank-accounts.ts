import type { BankLookup } from "@paysplit/contracts/beneficiaries";

import * as kora from "./kora/bank-accounts.js";
import * as monnify from "./monnify/bank-accounts.js";

/** Monnify by default, since it also pays beneficiaries; BANK_LOOKUP_PROVIDER=kora uses Kora instead. */
function bankLookupProvider() {
  return process.env.BANK_LOOKUP_PROVIDER?.trim() === "kora" ? kora : monnify;
}

export function listNigerianBanks() {
  return bankLookupProvider().listNigerianBanks();
}

export function resolveNigerianAccount(input: BankLookup) {
  return bankLookupProvider().resolveNigerianAccount(input);
}
