import type {
  SandboxDisbursementInput, SandboxLedger, SandboxOverview,
} from "@paysplit/contracts/monnify-sandbox";

import { apiRequest } from "./client";

export function getSandboxOverview(signal?: AbortSignal) {
  return apiRequest<SandboxOverview>("monnify-sandbox", { signal });
}

export function simulateSandboxDisbursement(body: SandboxDisbursementInput) {
  return apiRequest<SandboxLedger>("monnify-sandbox/disbursements", { body });
}
