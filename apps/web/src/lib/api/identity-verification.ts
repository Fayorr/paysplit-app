import type {
  IdentityVerificationProgress,
  InternationalVerification,
  NigeriaSandboxProgress,
  NigeriaSandboxStepResult,
  SandboxCheckInput,
} from "@paysplit/contracts/identity-verification";

import { apiRequest } from "./client";

const endpoint = "identity-verification/sandbox";

export function getIdentityVerificationProgress(signal: AbortSignal) {
  return apiRequest<IdentityVerificationProgress>("identity-verification/status", { signal });
}

export function getNigeriaSandboxProgress(signal: AbortSignal) {
  return apiRequest<NigeriaSandboxProgress>(endpoint, { signal });
}

export function runSandboxCheck(input: SandboxCheckInput, signal: AbortSignal) {
  return apiRequest<NigeriaSandboxStepResult>(endpoint, { body: input, signal });
}

export function getInternationalVerification(signal?: AbortSignal) {
  return apiRequest<InternationalVerification>("identity-verification/international", { signal });
}

export function startInternationalVerification() {
  return apiRequest<InternationalVerification>("identity-verification/international", { method: "POST" });
}
