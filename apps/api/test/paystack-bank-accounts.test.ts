import assert from "node:assert/strict";
import { test } from "node:test";

import { listNigerianBanks, resolveNigerianAccount } from "../src/integrations/bank-accounts.js";
import { ApiError } from "../src/middleware/api-errors.js";

const zenith = { code: "057", name: "Zenith Bank", active: true, is_deleted: false, type: "nuban" };
const input = { bankCode: zenith.code, accountNumber: "0020000001" };
const bankPage = (data = [zenith], next: string | null = null) => Response.json({
  status: true, data, meta: { next },
});
const expectedError = (status: number, code?: string) => (error: unknown) =>
  error instanceof ApiError && error.status === status && error.code === code;

process.env.BANK_LOOKUP_PROVIDER = "paystack";
process.env.PAYSTACK_TEST_SECRET_KEY = "sk_test_fixture";

test("the bank list follows the cursor and returns unique active NUBAN banks", async (context) => {
  const fetch = context.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    const requested = new URL(url);
    assert.equal(requested.origin, "https://api.paystack.co");
    assert.equal(requested.pathname, "/bank");
    assert.equal(requested.searchParams.get("country"), "nigeria");
    assert.equal(requested.searchParams.get("currency"), "NGN");
    assert.equal(requested.searchParams.get("use_cursor"), "true");
    assert.deepEqual(options.headers, { Authorization: "Bearer sk_test_fixture" });
    assert.equal(options.redirect, "error");

    if (requested.searchParams.get("next") === "page+2=") {
      return bankPage([zenith, { ...zenith, code: "044", name: "Access Bank" }]);
    }
    assert.equal(requested.searchParams.has("next"), false);
    return bankPage([
      zenith,
      { ...zenith, code: "111", active: false },
      { ...zenith, code: "222", is_deleted: true },
      { ...zenith, code: "333", type: "mobile_money" },
    ], "page+2=");
  });

  assert.deepEqual(await listNigerianBanks(), [
    { code: "044", name: "Access Bank" },
    { code: "001", name: "Paystack Test Bank" },
    { code: "057", name: "Zenith Bank" },
  ]);
  assert.equal(fetch.mock.callCount(), 2);
});

test("the Paystack test bank resolves synthetic accounts even though it is absent from the catalogue", async (context) => {
  context.mock.method(globalThis, "fetch", async (url: string) => {
    const requested = new URL(url);
    if (requested.pathname === "/bank") return bankPage();

    assert.equal(requested.searchParams.get("bank_code"), "001");
    return Response.json({ status: true, data: { account_number: input.accountNumber, account_name: "Test Payee" } });
  });
  assert.deepEqual(await resolveNigerianAccount({ ...input, bankCode: "001" }),
    { bankName: "Paystack Test Bank", accountName: "Test Payee" });
});

test("account lookup preserves leading zeroes and uses the name of the selected bank", async (context) => {
  context.mock.method(globalThis, "fetch", async (url: string) => {
    const requested = new URL(url);
    if (requested.pathname === "/bank") return bankPage();

    assert.equal(requested.pathname, "/bank/resolve");
    assert.equal(requested.searchParams.get("bank_code"), input.bankCode);
    assert.equal(requested.searchParams.get("account_number"), input.accountNumber);
    return Response.json({ status: true, data: { account_number: input.accountNumber, account_name: "Test Payee" } });
  });

  assert.deepEqual(await resolveNigerianAccount(input), { bankName: "Zenith Bank", accountName: "Test Payee" });
});

test("an unsupported bank fails before sending the account number to Paystack", async (context) => {
  const fetch = context.mock.method(globalThis, "fetch", async () => bankPage());

  await assert.rejects(resolveNigerianAccount({ ...input, bankCode: "111" }), expectedError(422, "BANK_ACCOUNT_UNVERIFIED"));
  assert.equal(fetch.mock.callCount(), 1);
});

test("an account rejection is distinct from an invalid or unavailable provider response", async (context) => {
  const fetch = context.mock.method(globalThis, "fetch", async (url: string) => {
    if (new URL(url).pathname === "/bank") return bankPage();
    return Response.json({ status: false }, { status: 422 });
  });
  await assert.rejects(resolveNigerianAccount(input), expectedError(422, "BANK_ACCOUNT_UNVERIFIED"));

  fetch.mock.mockImplementation(async (url: string) => {
    if (new URL(url).pathname === "/bank") return bankPage();
    return Response.json({ status: false }, { status: 429 });
  });
  await assert.rejects(resolveNigerianAccount(input), expectedError(429, "BANK_LOOKUP_RATE_LIMITED"));

  fetch.mock.mockImplementation(async (url: string) => {
    if (new URL(url).pathname === "/bank") return bankPage();
    return Response.json({ status: true, data: { account_number: "1234567890", account_name: "Test Payee" } });
  });
  await assert.rejects(resolveNigerianAccount(input), expectedError(502));
});

test("the Paystack adapter rejects a live key before making a request", async (context) => {
  const fetch = context.mock.method(globalThis, "fetch");
  process.env.PAYSTACK_TEST_SECRET_KEY = "sk_live_fixture";
  try {
    await assert.rejects(listNigerianBanks(), expectedError(503, "BANK_LOOKUP_UNAVAILABLE"));
    assert.equal(fetch.mock.callCount(), 0);
  } finally {
    process.env.PAYSTACK_TEST_SECRET_KEY = "sk_test_fixture";
  }
});
