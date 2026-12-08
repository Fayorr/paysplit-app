import {
  nigeriaSandboxNumbers,
  type SandboxVerificationAvailability,
  type SandboxVerificationMethod,
  type SandboxVerificationResult,
} from "@paysplit/contracts/identity-verification";

import { isDojahSandboxConfigured, submitDojahSample } from "../../integrations/dojah/sandbox.js";
import { isPremblySandboxConfigured, submitPremblySample } from "../../integrations/prembly/sandbox.js";
import { ApiError } from "../../middleware/api-errors.js";
import type { VerifiedSessionLocals } from "../../middleware/verified-session.js";
import { getProfile } from "../profile/profile.service.js";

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
