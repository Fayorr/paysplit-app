import type {
  Bank, BankLookup, BankLookupResult, Beneficiary, CreateBeneficiary, UpdateBeneficiary,
} from "@paysplit/contracts/beneficiaries";

import { apiRequest } from "./client";

export function listBeneficiaries(signal: AbortSignal) {
  return apiRequest<Beneficiary[]>("beneficiaries", { signal });
}

export function getBeneficiary(id: string, signal: AbortSignal) {
  return apiRequest<Beneficiary>(`beneficiaries/${id}`, { signal });
}

export function listBanks(signal: AbortSignal) {
  return apiRequest<Bank[]>("beneficiaries/banks", { signal });
}

export function lookupBankAccount(body: BankLookup) {
  return apiRequest<BankLookupResult>("beneficiaries/bank-lookup", { body });
}

export function createBeneficiary(body: CreateBeneficiary) {
  return apiRequest<Beneficiary>("beneficiaries", { body });
}

export function updateBeneficiary(id: string, body: UpdateBeneficiary) {
  return apiRequest<Beneficiary>(`beneficiaries/${id}`, { body, method: "PUT" });
}

export function removeBeneficiary(id: string) {
  return apiRequest<void>(`beneficiaries/${id}`, { method: "DELETE" });
}
