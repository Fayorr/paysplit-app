import type {
  SandboxVerificationAvailability,
  SandboxVerificationMethod,
  SandboxVerificationResult,
} from "@paysplit/contracts/identity-verification";

import { isPremblySandboxConfigured, submitPremblySample } from "../../integrations/prembly/sandbox.js";
import { ApiError } from "../../middleware/api-errors.js";
import type { VerifiedSessionLocals } from "../../middleware/verified-session.js";
import { getProfile } from "../profile/profile.service.js";

export async function getVerificationCountry(
  { client, account }: VerifiedSessionLocals["session"],
  route: "nigeria" | "international",
) {
  const profile = await getProfile(client, account.id);
  if (!profile) throw new ApiError(409, "Save your profile basics to begin verification.");
  const region = profile.country === "NG" ? "nigeria" : "international";
  if (route !== region) throw new ApiError(409, "Use the verification flow for your country of residence.");
  return profile.country;
}

export function getSandboxAvailability(): SandboxVerificationAvailability {
  return { available: isPremblySandboxConfigured() };
}

export async function runSandboxCheck(method: SandboxVerificationMethod): Promise<SandboxVerificationResult> {
  await submitPremblySample(method);
  return { mode: "sandbox", method, outcome: "sample_received" };
}
