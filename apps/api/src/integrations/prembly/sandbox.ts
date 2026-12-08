import { sandboxIdentityNumbers, type SandboxVerificationMethod } from "@paysplit/contracts/identity-verification";
import { z } from "zod";

import { ApiError } from "../../middleware/api-errors.js";

const verificationUrl = "https://api.prembly.com/api/v1/verification/api/";
// A generated solid PNG exercises the sandbox image schema without a face photo.
const sampleImage = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAeAAAAHgAQAAAABVr4M4AAAAM0lEQVR42u3BMQEAAADCoPVPbQwfoAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB4GnJgAAFv+CCIAAAAAElFTkSuQmCC";
const samples = {
  bvn: { endpoint: "bvn/", body: { number: sandboxIdentityNumbers.bvn } },
  nin: { endpoint: "nin_level_2/", body: { number: sandboxIdentityNumbers.nin } },
  liveness: { endpoint: "liveliness_check/", body: { image: sampleImage } },
} satisfies Record<SandboxVerificationMethod, { endpoint: string; body: Record<string, string> }>;

const responseSchema = z.object({
  status: z.boolean(),
  response_code: z.string(),
  billing_info: z.object({ was_charged: z.literal(false) }).optional(),
});

function sandboxKey() {
  const key = process.env.PREMBLY_TEST_SECRET_KEY?.trim();
  return key && /^test_sk_\S+$/.test(key) ? key : undefined;
}

export function isPremblySandboxConfigured() {
  return Boolean(sandboxKey());
}

export async function submitPremblySample(method: SandboxVerificationMethod) {
  const key = sandboxKey();
  if (!key) {
    throw new ApiError(503, "Prembly sandbox checks are currently unavailable.", "IDENTITY_SANDBOX_UNAVAILABLE");
  }

  const sample = samples[method];
  const response = await fetch(`${verificationUrl}${sample.endpoint}`, {
    method: "POST",
    headers: { "X-API-Key": key, "Content-Type": "application/json" },
    body: JSON.stringify(sample.body),
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  }).catch(() => {
    throw new ApiError(502, "Prembly could not be reached. Try again shortly.", "IDENTITY_SANDBOX_PROVIDER_ERROR");
  });

  if (response.status === 401 || response.status === 403) {
    throw new ApiError(503, "Prembly refused access to this sandbox check.", "IDENTITY_SANDBOX_ACCESS_DENIED");
  }
  if (response.status === 429) {
    throw new ApiError(429, "Prembly is limiting sandbox requests. Try again shortly.", "IDENTITY_SANDBOX_RATE_LIMITED");
  }

  const result = responseSchema.safeParse(await response.json().catch(() => null));
  if (!response.ok || !result.success || result.data.response_code !== "00" || !result.data.status) {
    throw new ApiError(502, "Prembly did not return a successful sample result.", "IDENTITY_SANDBOX_PROVIDER_ERROR");
  }
}
