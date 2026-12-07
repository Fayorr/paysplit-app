import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";

import { ApiError } from "../src/middleware/api-errors.js";
import { checkMonnifyWebhookToken, confirmMonnifySandboxCollection } from "../src/modules/salary-collections/monnify-sandbox.service.js";

const reference = "MNFY|22|20261207115637|000140";
const payment = {
  transactionReference: reference,
  paymentReference: "reference-test-123",
  paymentStatus: "PAID",
  paymentMethod: "CARD",
  currency: "NGN",
  amountPaid: "1250.19",
  settlementAmount: "1240.05",
  product: { type: "WEB_SDK", reference: "reference-test-123" },
};
const accountReference = "test-reserved-account";
const payload = Buffer.from(JSON.stringify({
  eventType: "SUCCESSFUL_TRANSACTION",
  eventData: { transactionReference: reference, amountPaid: 999, product: { type: "RESERVED_ACCOUNT", reference: "untrusted" } },
}));
const signature = createHmac("sha512", "fixture_secret").update(payload).digest("hex");
const envelope = (responseBody: object) => Response.json({ requestSuccessful: true, responseBody });
const status = (expected: number) => (error: unknown) => error instanceof ApiError && error.status === expected;

process.env.MONNIFY_TEST_API_KEY = "MK_TEST_FIXTURE";
process.env.MONNIFY_TEST_SECRET_KEY = "fixture_secret";
process.env.MONNIFY_TEST_CONTRACT_CODE = "1234567890";
process.env.MONNIFY_TEST_WEBHOOK_TOKEN = "a".repeat(64);

test("the callback token restricts access", () => {
  assert.doesNotThrow(() => checkMonnifyWebhookToken("a".repeat(64)));
  assert.throws(() => checkMonnifyWebhookToken("b".repeat(64)), status(404));
  assert.throws(() => checkMonnifyWebhookToken("a".repeat(63)), status(404));
});

test("an unsigned sandbox notification uses the provider's classification and amount", async (context) => {
  const fetch = context.mock.method(globalThis, "fetch", async (url: URL, options: RequestInit) => {
    assert.equal(url.origin, "https://sandbox.monnify.com");
    assert.equal(options.redirect, "error");
    if (url.pathname === "/api/v1/auth/login") {
      assert.equal(options.method, "POST");
      assert.equal(new Headers(options.headers).get("Authorization"),
        "Basic " + Buffer.from("MK_TEST_FIXTURE:fixture_secret").toString("base64"));
      return envelope({ accessToken: "fixture" });
    }
    assert.equal(url.pathname, "/api/v2/transactions/" + encodeURIComponent(reference));
    assert.equal(new Headers(options.headers).get("Authorization"), "Bearer fixture");
    return envelope(payment);
  });

  assert.deepEqual(await confirmMonnifySandboxCollection(payload, undefined), {
    transaction_reference: reference,
    payment_reference: payment.paymentReference,
    kind: "card_checkout",
    account_reference: null,
    amount_paid_minor: 125019,
    settlement_minor: 124005,
  });
  assert.equal(fetch.mock.callCount(), 2);
});

test("only a provider-confirmed reserved account in the configured contract becomes a reserved receipt", async (context) => {
  let contractCode = "1234567890";
  context.mock.method(globalThis, "fetch", async (url: URL) => {
    if (url.pathname === "/api/v1/auth/login") return envelope({ accessToken: "fixture" });
    if (url.pathname === "/api/v2/bank-transfer/reserved-accounts/" + accountReference) {
      return envelope({ accountReference, contractCode });
    }
    return envelope({ ...payment, paymentMethod: "ACCOUNT_TRANSFER", product: { type: "RESERVED_ACCOUNT", reference: accountReference } });
  });

  const receipt = await confirmMonnifySandboxCollection(payload, signature);
  assert.equal(receipt?.kind, "reserved_account");
  assert.equal(receipt.account_reference, accountReference);

  contractCode = "1234567891";
  await assert.rejects(confirmMonnifySandboxCollection(payload, signature), status(422));
});

test("a signed but modified notification fails without contacting the provider", async (context) => {
  const fetch = context.mock.method(globalThis, "fetch");
  const tampered = Buffer.from(payload.toString().replace("999", "998"));
  await assert.rejects(confirmMonnifySandboxCollection(tampered, signature), status(401));
  assert.equal(fetch.mock.callCount(), 0);
});

test("unconfirmed payments are retried and unrelated notifications are ignored", async (context) => {
  const fetch = context.mock.method(globalThis, "fetch", async (url: URL) => {
    if (url.pathname === "/api/v1/auth/login") return envelope({ accessToken: "fixture" });
    return envelope({ ...payment, paymentStatus: "PENDING" });
  });

  assert.equal(await confirmMonnifySandboxCollection(Buffer.from('{"eventType":"SETTLEMENT_COMPLETION"}'), undefined), null);
  assert.equal(fetch.mock.callCount(), 0);
  await assert.rejects(confirmMonnifySandboxCollection(payload, undefined), status(503));
});
