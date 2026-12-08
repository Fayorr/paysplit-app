import type {
  SandboxAccountInput, SandboxDepositInput, SandboxDisbursementInput, SandboxLedger, SandboxOverview,
} from "@paysplit/contracts/monnify-sandbox";

import { apiRequest } from "./client";

export function getSandboxOverview(signal?: AbortSignal) {
  return apiRequest<SandboxOverview>("monnify-sandbox", { signal });
}

export function linkSandboxAccount(body: SandboxAccountInput) {
  return apiRequest<SandboxLedger>("monnify-sandbox/admin/account", { body });
}

export function simulateSandboxDeposit(body: SandboxDepositInput) {
  return apiRequest<SandboxLedger>("monnify-sandbox/admin/deposits", { body });
}

export function simulateSandboxDisbursement(body: SandboxDisbursementInput) {
  return apiRequest<SandboxLedger>("monnify-sandbox/disbursements", { body });
}
