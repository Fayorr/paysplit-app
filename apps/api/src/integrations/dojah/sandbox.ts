import { nigeriaSandboxNumbers, type SandboxVerificationMethod } from "@paysplit/contracts/identity-verification";
import { z } from "zod";

import { ApiError } from "../../middleware/api-errors.js";
import { sandboxImageBase64 } from "../sandbox-identity-image.js";

const origin = "https://sandbox.dojah.io";
const numbers = nigeriaSandboxNumbers.dojah;
const matchedField = z.object({ status: z.literal(true) });
const checks = {
  bvn: {
    path: "/api/v1/kyc/bvn",
    query: { bvn: numbers.bvn, first_name: "John", last_name: "Musa", dob: "1997-05-16" },
    result: z.object({ entity: z.object({
      bvn: z.union([z.string().regex(/^[\d*]{11}$/), matchedField]),
      first_name: matchedField,
      last_name: matchedField,
    }) }),
  },
  nin: {
    path: "/api/v1/kyc/nin",
    query: { nin: numbers.nin },
    result: z.object({ entity: z.object({ first_name: z.string().min(1), last_name: z.string().min(1) }) }),
  },
  liveness: {
    path: "/api/v1/ml/liveness",
    body: { image: sandboxImageBase64 },
    result: z.object({ entity: z.object({ liveness: z.object({ liveness_check: z.literal(true) }) }) }),
  },
} as const;

function credentials() {
  const appId = process.env.DOJAH_SANDBOX_APP_ID?.trim();
  const secret = process.env.DOJAH_SANDBOX_SECRET_KEY?.trim();
  return appId && secret && /^\S+$/.test(appId) && /^\S+$/.test(secret) ? { appId, secret } : null;
}

export function isDojahSandboxConfigured() {
  return Boolean(credentials());
}

export async function submitDojahSample(method: SandboxVerificationMethod) {
  const config = credentials();
  if (!config) throw new ApiError(503, "Dojah sandbox keys are missing.", "IDENTITY_SANDBOX_UNAVAILABLE");

  const check = checks[method];
  const endpoint = new URL(check.path, origin);
  if ("query" in check) endpoint.search = new URLSearchParams(check.query).toString();
  const body = "body" in check ? JSON.stringify(check.body) : undefined;
  const response = await fetch(endpoint, {
    method: body ? "POST" : "GET",
    headers: {
      AppId: config.appId,
      Authorization: config.secret,
      ...(body && { "Content-Type": "application/json" }),
    },
    body,
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  }).catch(() => {
    throw new ApiError(502, "Dojah could not be reached. Try again shortly.", "IDENTITY_SANDBOX_PROVIDER_ERROR");
  });

  if (response.status === 401 || response.status === 403) {
    throw new ApiError(503, "Dojah refused access. Check your sandbox keys and app permissions.", "IDENTITY_SANDBOX_ACCESS_DENIED");
  }
  if (response.status === 429) {
    throw new ApiError(429, "Dojah is limiting sandbox requests. Try again shortly.", "IDENTITY_SANDBOX_RATE_LIMITED");
  }
  const data = await response.json().catch(() => null) as unknown;
  if (!response.ok || !check.result.safeParse(data).success) {
    throw new ApiError(502, "Dojah did not return the expected sandbox result.", "IDENTITY_SANDBOX_PROVIDER_ERROR");
  }
}
