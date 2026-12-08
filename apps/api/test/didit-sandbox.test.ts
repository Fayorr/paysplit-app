import assert from "node:assert/strict";
import { test } from "node:test";

import { createDiditSandboxSession, getDiditSandboxStatus } from "../src/integrations/didit/sandbox.js";

const config = { apiKey: "fixture", workflowId: "0e50a3e4-aa8d-48de-af8e-91b51b47c051" };
const session = "70a87540-dfee-4b3f-b68f-a1c0fc15e51a";
const reference = "paysplit:fixture:US";
const approvedCheck = [{ status: "Approved" }];

test("creates a sandbox-only session using an idempotency key and returns the Didit-hosted URL", async (context) => {
  const url = "https://verify.didit.me/session/fixture";
  context.mock.method(globalThis, "fetch", async (endpoint: URL, options: RequestInit) => {
    assert.equal(endpoint.href, "https://verification.didit.me/v3/session/");
    assert.equal(new Headers(options.headers).get("Idempotency-Key"), "stable-request");
    const body = JSON.parse(String(options.body));
    assert.equal(body.sandbox_scenario, "approve");
    assert.equal(body.vendor_data, reference);
    return Response.json({ session_id: session, workflow_id: config.workflowId, url, vendor_data: reference });
  });

  assert.deepEqual(await createDiditSandboxSession(config, {
    requestId: "stable-request", callback: "http://localhost:3000/onboarding", reference,
  }), { id: session, url });
});

test("accepts approval only from the linked sandbox session with all three completed checks", async (context) => {
  let decision = {
    session_id: session,
    session_kind: "user",
    workflow_id: config.workflowId,
    vendor_data: reference,
    environment: "sandbox",
    status: "Approved",
    id_verifications: approvedCheck,
    liveness_checks: approvedCheck,
    face_matches: approvedCheck,
  };
  context.mock.method(globalThis, "fetch", async () => Response.json(decision));

  assert.equal(await getDiditSandboxStatus(config, session, reference), "approved");
  decision = { ...decision, liveness_checks: [] };
  await assert.rejects(getDiditSandboxStatus(config, session, reference), /verify identity, liveness, and face match/);

  decision = { ...decision, liveness_checks: approvedCheck, environment: "live" };
  await assert.rejects(getDiditSandboxStatus(config, session, reference), /expected verification decision/);
});
