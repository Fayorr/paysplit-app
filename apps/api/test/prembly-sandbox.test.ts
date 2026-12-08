import assert from "node:assert/strict";
import { test } from "node:test";

import { nigeriaSandboxNumbers, sandboxCheckSchema } from "@paysplit/contracts/identity-verification";

import { ApiError } from "../src/middleware/api-errors.js";
import { getSandboxAvailability, runSandboxCheck } from "../src/modules/identity-verification/identity-verification.service.js";

const expectedError = (status: number, code: string) => (error: unknown) =>
  error instanceof ApiError && error.status === status && error.code === code;

process.env.NIGERIA_IDENTITY_PROVIDER = "prembly";

test("the sandbox accepts only the test number for the selected method", () => {
  assert.equal(sandboxCheckSchema.safeParse({ method: "bvn" }).success, true);
  assert.equal(sandboxCheckSchema.safeParse({ method: "bvn", number: nigeriaSandboxNumbers.prembly.bvn }).success, true);
  assert.equal(sandboxCheckSchema.safeParse({ method: "nin", number: nigeriaSandboxNumbers.prembly.nin }).success, true);
  assert.equal(sandboxCheckSchema.safeParse({ method: "nin", number: nigeriaSandboxNumbers.prembly.bvn }).success, false);
  assert.equal(sandboxCheckSchema.safeParse({ method: "bvn", number: "00000000000" }).success, false);
  assert.equal(sandboxCheckSchema.safeParse({ method: "liveness", image: "photo" }).success, false);
  assert.equal(sandboxCheckSchema.safeParse({ method: "passport" }).success, false);
});

test("the adapter refuses missing, public, and live keys before sending any request", async (context) => {
  const fetch = context.mock.method(globalThis, "fetch");

  for (const key of ["", "test_pk_fixture", "live_sk_fixture"]) {
    process.env.PREMBLY_TEST_SECRET_KEY = key;
    assert.deepEqual(getSandboxAvailability(), { provider: "prembly", available: false });
    await assert.rejects(runSandboxCheck("bvn"), expectedError(503, "IDENTITY_SANDBOX_UNAVAILABLE"));
  }

  assert.equal(fetch.mock.callCount(), 0);
});

test("each method sends its built-in sample and discards the provider data", async (context) => {
  const samples = [
    ["bvn", "/api/v1/verification/api/bvn/"],
    ["nin", "/api/v1/verification/api/nin_level_2/"],
    ["liveness", "/api/v1/verification/api/liveliness_check/"],
  ] as const;

  process.env.PREMBLY_TEST_SECRET_KEY = "test_sk_fixture";
  const fetch = context.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    assert.equal(new URL(url).origin, "https://api.prembly.com");
    assert.equal(options.method, "POST");
    assert.equal(options.redirect, "error");
    assert.equal(new Headers(options.headers).get("X-API-Key"), "test_sk_fixture");

    return Response.json({
      status: true,
      response_code: "00",
      data: { firstName: "Demo" },
      billing_info: { was_charged: false },
      verification: { status: "VERIFIED" },
    });
  });

  assert.deepEqual(getSandboxAvailability(), { provider: "prembly", available: true });
  for (const [method, path] of samples) {
    assert.deepEqual(await runSandboxCheck(method), { mode: "sandbox", method, outcome: "sample_received" });
    const [url, options] = fetch.mock.calls.at(-1)!.arguments;
    assert.equal(new URL(url).pathname, path);
    const body = JSON.parse(String(options.body));
    if (method === "liveness") {
      assert.deepEqual(Object.keys(body), ["image"]);
      assert.match(body.image, /^data:image\/png;base64,iVBOR/);
    } else {
      assert.deepEqual(body, { number: method === "bvn" ? "54651333604" : "01234567890" });
    }
  }
});

test("provider failures and a reported charge cannot become a successful sample", async (context) => {
  process.env.PREMBLY_TEST_SECRET_KEY = "test_sk_fixture";
  const denied = context.mock.method(globalThis, "fetch", async () => new Response(null, { status: 403 }));
  await assert.rejects(runSandboxCheck("bvn"), expectedError(503, "IDENTITY_SANDBOX_ACCESS_DENIED"));

  denied.mock.mockImplementation(async () => new Response(null, { status: 429 }));
  await assert.rejects(runSandboxCheck("bvn"), expectedError(429, "IDENTITY_SANDBOX_RATE_LIMITED"));

  denied.mock.mockImplementation(async () => Response.json({ status: false, response_code: "05" }));
  await assert.rejects(runSandboxCheck("liveness"), expectedError(502, "IDENTITY_SANDBOX_PROVIDER_ERROR"));

  denied.mock.mockImplementation(async () => Response.json({
    status: true, response_code: "00", billing_info: { was_charged: true },
  }));
  await assert.rejects(runSandboxCheck("nin"), expectedError(502, "IDENTITY_SANDBOX_PROVIDER_ERROR"));
});
