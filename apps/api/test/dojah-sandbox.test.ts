import assert from "node:assert/strict";
import { test } from "node:test";

import { nigeriaSandboxNumbers } from "@paysplit/contracts/identity-verification";

import { ApiError } from "../src/middleware/api-errors.js";
import { getSandboxAvailability, runSandboxCheck } from "../src/modules/identity-verification/identity-verification.service.js";

const dojah = nigeriaSandboxNumbers.dojah;

const isError = (status: number, code: string) => (error: unknown) =>
  error instanceof ApiError && error.status === status && error.code === code;

test("Dojah sends only fixed samples to its sandbox with raw server-side authorization", async (context) => {
  process.env.NIGERIA_IDENTITY_PROVIDER = "dojah";
  process.env.DOJAH_SANDBOX_APP_ID = "fixture-app";
  process.env.DOJAH_SANDBOX_SECRET_KEY = "fixture-secret";

  const fetch = context.mock.method(globalThis, "fetch", async (endpoint: URL, options: RequestInit) => {
    assert.equal(endpoint.origin, "https://sandbox.dojah.io");
    assert.equal(options.redirect, "error");
    const headers = new Headers(options.headers);
    assert.equal(headers.get("AppId"), "fixture-app");
    assert.equal(headers.get("Authorization"), "fixture-secret");

    switch (endpoint.pathname) {
      case "/api/v1/kyc/bvn":
        assert.equal(options.method, "GET");
        assert.equal(endpoint.searchParams.get("bvn"), dojah.bvn);
        return Response.json({ entity: {
          bvn: dojah.bvn, first_name: { status: true }, last_name: { status: true },
        } });
      case "/api/v1/kyc/nin":
        assert.equal(options.method, "GET");
        assert.equal(endpoint.searchParams.get("nin"), dojah.nin);
        return Response.json({ entity: { first_name: "John", last_name: "Musa" } });
      case "/api/v1/ml/liveness":
        assert.equal(options.method, "POST");
        assert.match(JSON.parse(String(options.body)).image, /^iVBOR/);
        return Response.json({ entity: { liveness: { liveness_check: true } } });
      default:
        throw new Error("Unexpected Dojah endpoint");
    }
  });

  assert.deepEqual(getSandboxAvailability(), { provider: "dojah", available: true });
  await assert.rejects(runSandboxCheck("bvn", nigeriaSandboxNumbers.prembly.bvn),
    isError(409, "IDENTITY_SANDBOX_SAMPLE_MISMATCH"));
  assert.equal(fetch.mock.callCount(), 0);
  for (const [method, number] of Object.entries(dojah) as [keyof typeof dojah, string][]) {
    assert.deepEqual(await runSandboxCheck(method, number), { mode: "sandbox", method, outcome: "sample_received" });
  }
  assert.deepEqual(await runSandboxCheck("liveness"), { mode: "sandbox", method: "liveness", outcome: "sample_received" });
  assert.equal(fetch.mock.callCount(), 3);
});

test("a missing or refused Dojah key never falls back to Prembly", async (context) => {
  process.env.NIGERIA_IDENTITY_PROVIDER = "dojah";
  process.env.PREMBLY_TEST_SECRET_KEY = "test_sk_fixture";
  delete process.env.DOJAH_SANDBOX_APP_ID;
  delete process.env.DOJAH_SANDBOX_SECRET_KEY;
  const fetch = context.mock.method(globalThis, "fetch", async () => new Response(null, { status: 401 }));

  assert.deepEqual(getSandboxAvailability(), { provider: "dojah", available: false });
  await assert.rejects(runSandboxCheck("bvn"), isError(503, "IDENTITY_SANDBOX_UNAVAILABLE"));
  assert.equal(fetch.mock.callCount(), 0);

  process.env.DOJAH_SANDBOX_APP_ID = "fixture-app";
  process.env.DOJAH_SANDBOX_SECRET_KEY = "fixture-secret";
  await assert.rejects(runSandboxCheck("nin"), isError(503, "IDENTITY_SANDBOX_ACCESS_DENIED"));
  assert.equal(fetch.mock.callCount(), 1);
});

test("Dojah accepts the documented BVN object only when the sandbox names match", async (context) => {
  process.env.NIGERIA_IDENTITY_PROVIDER = "dojah";
  process.env.DOJAH_SANDBOX_APP_ID = "fixture-app";
  process.env.DOJAH_SANDBOX_SECRET_KEY = "fixture-secret";
  let firstNameMatches = false;
  context.mock.method(globalThis, "fetch", async () => Response.json({ entity: {
    bvn: { status: true }, first_name: { status: firstNameMatches }, last_name: { status: true },
  } }));

  await assert.rejects(runSandboxCheck("bvn", dojah.bvn), isError(502, "IDENTITY_SANDBOX_PROVIDER_ERROR"));
  firstNameMatches = true;
  assert.deepEqual(await runSandboxCheck("bvn", dojah.bvn), {
    mode: "sandbox", method: "bvn", outcome: "sample_received",
  });
});

test("a negative sandbox liveness result cannot advance onboarding", async (context) => {
  process.env.NIGERIA_IDENTITY_PROVIDER = "dojah";
  process.env.DOJAH_SANDBOX_APP_ID = "fixture-app";
  process.env.DOJAH_SANDBOX_SECRET_KEY = "fixture-secret";
  context.mock.method(globalThis, "fetch", async () => Response.json({
    entity: { liveness: { liveness_check: false } },
  }));

  await assert.rejects(runSandboxCheck("liveness"), isError(502, "IDENTITY_SANDBOX_PROVIDER_ERROR"));
});
