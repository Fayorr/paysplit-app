import type {
  SandboxVerificationAvailability,
  SandboxVerificationMethod,
  SandboxVerificationResult,
} from "@paysplit/contracts/identity-verification";

import { isPremblySandboxConfigured, submitPremblySample } from "../../integrations/prembly/sandbox.js";

export function getSandboxAvailability(): SandboxVerificationAvailability {
  return { available: isPremblySandboxConfigured() };
}

export async function runSandboxCheck(method: SandboxVerificationMethod): Promise<SandboxVerificationResult> {
  await submitPremblySample(method);
  return { mode: "sandbox", method, outcome: "sample_received" };
}
