import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

import { listNigerianBanks, resolveNigerianAccount } from "../src/integrations/bank-accounts.js";
import { clearBankListCache } from "../src/integrations/monnify/bank-accounts.js";
import { ApiError } from "../src/middleware/api-errors.js";

process.env.MONNIFY_TEST_API_KEY = "MK_TEST_FIXTURE";
process.env.MONNIFY_TEST_SECRET_KEY = "fixture-secret";
delete process.env.BANK_LOOKUP_PROVIDER;
delete process.env.MONNIFY_PROXY_URL;

const banks = [
  { name: "Zenith Bank", code: "057", ussdTemplate: null },
  { name: "Access Bank", code: "044" },
  { name: "Access Bank duplicate", code: "044" },
  { name: "Broken", code: "not-a-code" },
];

function monnify(validate: (url: URL) => Response) {
  return async (input: URL | string, init?: RequestInit) => {
    const url = new URL(String(input));
    assert.equal(url.origin, "https://sandbox.monnify.com");
    assert.equal(init?.redirect, "error");
    if (url.pathname === "/api/v1/auth/login") return Response.json({ requestSuccessful: true, responseBody: { accessToken: "token" } });
    assert.deepEqual(init?.headers, { Authorization: "Bearer token" });
    if (url.pathname === "/api/v1/banks") return Response.json({ requestSuccessful: true, responseBody: banks });
    return validate(url);
  };
}

beforeEach(() => clearBankListCache());

test("the bank list comes from Monnify, unique by code and sorted", async (context) => {
  context.mock.method(globalThis, "fetch", monnify(() => { throw new Error("unexpected"); }));
  assert.deepEqual(await listNigerianBanks(), [{ code: "044", name: "Access Bank" }, { code: "057", name: "Zenith Bank" }]);
});

test("account names are resolved with Monnify's v2 name enquiry", async (context) => {
  context.mock.method(globalThis, "fetch", monnify((url) => {
    assert.equal(url.pathname, "/api/v2/disbursements/account/validate");
    assert.equal(url.searchParams.get("bankCode"), "057");
    assert.equal(url.searchParams.get("accountNumber"), "0020000001");
    return Response.json({ requestSuccessful: true, responseBody: { accountNumber: "0020000001", accountName: "ADA OBI", bankCode: "057" } });
  }));
  assert.deepEqual(await resolveNigerianAccount({ bankCode: "057", accountNumber: "0020000001" }),
    { bankName: "Zenith Bank", accountName: "ADA OBI" });
});

test("an account Monnify cannot find is reported as unverified, and unknown banks are refused", async (context) => {
  context.mock.method(globalThis, "fetch", monnify(() =>
    Response.json({ requestSuccessful: false, responseMessage: "Account not found" }, { status: 400 })));
  const unverified = (error: unknown) => error instanceof ApiError && error.status === 422 && error.code === "BANK_ACCOUNT_UNVERIFIED";
  await assert.rejects(resolveNigerianAccount({ bankCode: "057", accountNumber: "0020000001" }), unverified);
  await assert.rejects(resolveNigerianAccount({ bankCode: "001", accountNumber: "1000000001" }), unverified);
});
