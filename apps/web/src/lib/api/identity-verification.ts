import type {
  InternationalVerification,
  SandboxVerificationAvailability,
  SandboxVerificationMethod,
  SandboxVerificationResult,
} from "@paysplit/contracts/identity-verification";

import { apiRequest } from "./client";

const endpoint = "identity-verification/sandbox";

export function getSandboxAvailability(signal: AbortSignal) {
  return apiRequest<SandboxVerificationAvailability>(endpoint, { signal });
}

export function runSandboxCheck(method: SandboxVerificationMethod, signal: AbortSignal) {
  return apiRequest<SandboxVerificationResult>(endpoint, { body: { method }, signal });
}

export function getInternationalVerification(signal?: AbortSignal) {
  return apiRequest<InternationalVerification>("identity-verification/international", { signal });
}

export function startInternationalVerification() {
  return apiRequest<InternationalVerification>("identity-verification/international", { method: "POST" });
}
