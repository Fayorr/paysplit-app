import {
  nigeriaSandboxNumbers,
  type IdentityVerificationProgress,
  type NigeriaSandboxProgress,
  type NigeriaSandboxStepResult,
  type SandboxCheckInput,
  type SandboxVerificationAvailability,
  type SandboxVerificationMethod,
  type SandboxVerificationResult,
} from "@paysplit/contracts/identity-verification";

import { isDojahSandboxConfigured, submitDojahSample } from "../../integrations/dojah/sandbox.js";
import { isPremblySandboxConfigured, submitPremblySample } from "../../integrations/prembly/sandbox.js";
import { ApiError } from "../../middleware/api-errors.js";
import type { VerifiedSessionLocals } from "../../middleware/verified-session.js";
import { getProfile } from "../profile/profile.service.js";
import { internationalVerification } from "./international-verification.service.js";
import { nigeriaSandboxProgressRepository } from "./nigeria-sandbox-progress.repository.js";

const providers = {
  dojah: { configured: isDojahSandboxConfigured, submit: submitDojahSample },
  prembly: { configured: isPremblySandboxConfigured, submit: submitPremblySample },
};

function activeProvider() {
  const provider = process.env.NIGERIA_IDENTITY_PROVIDER?.trim().toLowerCase() || "prembly";
  if (provider !== "dojah" && provider !== "prembly") {
    throw new ApiError(503, "The Nigerian verification provider is not configured.", "IDENTITY_SANDBOX_UNAVAILABLE");
  }
  return provider;
}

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
  const provider = activeProvider();
  return { provider, available: providers[provider].configured() };
}

export async function runSandboxCheck(method: SandboxVerificationMethod, number?: string): Promise<SandboxVerificationResult> {
  const provider = activeProvider();
  if (method !== "liveness" && number !== undefined && number !== nigeriaSandboxNumbers[provider][method]) {
    throw new ApiError(409, "Use the test number for the active provider. Reload onboarding for the current number.",
      "IDENTITY_SANDBOX_SAMPLE_MISMATCH");
  }

  await providers[provider].submit(method);
  return { mode: "sandbox", method, outcome: "sample_received" };
}

export async function getNigeriaSandboxProgress(userId: string): Promise<NigeriaSandboxProgress> {
  const availability = getSandboxAvailability();
  const stage = await nigeriaSandboxProgressRepository(userId, availability.provider).read();
  return { ...availability, stage };
}

export async function getIdentityVerificationProgress(
  { client, account }: VerifiedSessionLocals["session"],
): Promise<IdentityVerificationProgress> {
  const profile = await getProfile(client, account.id);
  if (!profile) return { mode: "sandbox", stage: "not_started" };

  if (profile.country === "NG") {
    const { stage } = await getNigeriaSandboxProgress(account.id);
    return { mode: "sandbox", stage: stage === "identity" ? "not_started" : stage === "liveness" ? "in_progress" : "complete" };
  }

  const { status } = await internationalVerification(account.id, profile.country);
  const stage = status === "approved" ? "complete"
    : status === "pending" || status === "in_review" ? "in_progress" : "not_started";
  return { mode: "sandbox", stage };
}

export async function runNigeriaSandboxStep(userId: string, input: SandboxCheckInput): Promise<NigeriaSandboxStepResult> {
  const progress = nigeriaSandboxProgressRepository(userId, activeProvider());
  if (input.method === "liveness") {
    const stage = await progress.read();
    if (stage === "identity") {
      throw new ApiError(409, "Complete a sandbox BVN or NIN check before liveness.", "IDENTITY_SANDBOX_ID_REQUIRED");
    }
    if (stage === "complete") return { mode: "sandbox", method: "liveness", outcome: "sample_received", stage };
    const result = await runSandboxCheck("liveness");
    return { ...result, stage: await progress.recordLiveness() };
  }

  const result = await runSandboxCheck(input.method, input.number);
  return { ...result, stage: await progress.recordIdentity() };
}
