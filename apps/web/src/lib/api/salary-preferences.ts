import type {
  ExpectedPayday, SalaryIncome, SalaryPreferences, SalaryPreferencesInput,
} from "@paysplit/contracts/salary-preferences";

import { apiRequest } from "./client";

export function getSalaryPreferences(signal: AbortSignal) {
  return apiRequest<SalaryPreferences>("salary-preferences", { signal });
}

export function saveSalaryPreferences(body: SalaryPreferencesInput) {
  return apiRequest<{ expectedPayday: ExpectedPayday }>("salary-preferences", { body, method: "PUT" });
}

export function getSalaryIncome(signal: AbortSignal) {
  return apiRequest<SalaryIncome>("salary-preferences/income", { signal });
}

export function saveSalaryIncome(body: SalaryIncome) {
  return apiRequest<SalaryIncome>("salary-preferences/income", { body, method: "PUT" });
}
