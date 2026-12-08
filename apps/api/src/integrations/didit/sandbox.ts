import type { InternationalVerificationStatus } from "@paysplit/contracts/identity-verification";
import { z } from "zod";

import { ApiError } from "../../middleware/api-errors.js";

const apiOrigin = "https://verification.didit.me";
const workflowIdSchema = z.uuid();
const hostedUrlSchema = z.url().refine((value) => {
  const url = new URL(value);
  return url.origin === "https://verify.didit.me" && !url.username && !url.password &&
    /^\/(?:[a-z]{2}\/)?session\/[^/]+\/?$/.test(url.pathname);
});
const sessionSchema = z.object({
  session_id: z.uuid(),
  session_kind: z.literal("user").optional(),
  vendor_data: z.string(),
  workflow_id: z.string(),
  url: hostedUrlSchema,
});
const checks = z.array(z.object({ status: z.string() })).nullish();
const decisionSchema = z.object({
  session_id: z.uuid(),
  session_kind: z.literal("user"),
  environment: z.literal("sandbox"),
  vendor_data: z.string(),
  workflow_id: z.string(),
  status: z.string(),
  id_verifications: checks,
  liveness_checks: checks,
  face_matches: checks,
});

export function getDiditSandboxConfig() {
  const apiKey = process.env.DIDIT_SANDBOX_API_KEY?.trim();
  const workflowId = workflowIdSchema.safeParse(process.env.DIDIT_SANDBOX_WORKFLOW_ID?.trim());
  return apiKey && workflowId.success ? { apiKey, workflowId: workflowId.data } : null;
}

type DiditConfig = NonNullable<ReturnType<typeof getDiditSandboxConfig>>;

async function request(config: DiditConfig, path: string, payload?: { data: object; requestId: string }) {
  const response = await fetch(new URL(path, apiOrigin), {
    method: payload ? "POST" : "GET",
    headers: {
      "X-API-Key": config.apiKey,
      ...(payload && { "Content-Type": "application/json", "Idempotency-Key": payload.requestId }),
    },
    body: payload ? JSON.stringify(payload.data) : undefined,
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  }).catch(() => { throw new ApiError(502, "Didit could not be reached. Try again shortly."); });

  if (response.status === 429 || response.status === 409) {
    throw new ApiError(response.status, "Try the Didit verification again shortly.");
  }
  if (!response.ok) {
    throw new ApiError(502, "Didit could not process this sandbox request. Check the Test mode key and workflow.");
  }
  return response.json().catch(() => null) as Promise<unknown>;
}

export async function createDiditSandboxSession(config: DiditConfig, input: {
  requestId: string;
  reference: string;
  callback: string;
}) {
  const result = sessionSchema.safeParse(await request(config, "/v3/session/", {
    requestId: input.requestId,
    data: {
      workflow_id: config.workflowId,
      vendor_data: input.reference,
      callback: input.callback,
      callback_method: "both",
      // Didit refuses this field on live keys. The sample still exercises the hosted workflow.
      sandbox_scenario: "approve",
    },
  }));
  if (!result.success || result.data.vendor_data !== input.reference || result.data.workflow_id !== config.workflowId) {
    throw new ApiError(502, "Didit did not return the expected sandbox verification session.");
  }
  return { id: result.data.session_id, url: result.data.url };
}

function statusKey(value: string) {
  return value.toLowerCase().replaceAll("_", " ").trim();
}

export async function getDiditSandboxStatus(
  config: DiditConfig,
  sessionId: string,
  reference: string,
): Promise<InternationalVerificationStatus> {
  const decision = decisionSchema.safeParse(await request(config, `/v3/session/${encodeURIComponent(sessionId)}/decision/`));
  if (!decision.success || decision.data.session_id !== sessionId || decision.data.vendor_data !== reference ||
      decision.data.workflow_id !== config.workflowId) {
    throw new ApiError(502, "Didit did not return the expected verification decision.");
  }

  const { status, id_verifications, liveness_checks, face_matches } = decision.data;
  switch (statusKey(status)) {
    case "approved":
      if (![id_verifications, liveness_checks, face_matches]
        .every((results) => results?.some((result) => statusKey(result.status) === "approved"))) {
        throw new ApiError(502, "The Didit workflow must verify identity, liveness, and face match.");
      }
      return "approved";
    case "declined":
    case "rejected":
      return "rejected";
    case "abandoned":
    case "expired":
    case "kyc expired":
      return "expired";
    case "in review":
    case "submitted":
      return "in_review";
    default:
      return "pending";
  }
}
