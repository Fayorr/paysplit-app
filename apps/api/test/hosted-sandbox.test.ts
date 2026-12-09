import assert from "node:assert/strict";
import { test } from "node:test";

import type { Account } from "@paysplit/contracts/auth";
import { paystackSandboxAccount } from "@paysplit/contracts/beneficiaries";

import { listNigerianBanks, resolveNigerianAccount } from "../src/integrations/paystack/bank-accounts.js";
import { ApiError } from "../src/middleware/api-errors.js";
import { isSandboxAdmin, isSandboxEnabled } from "../src/middleware/sandbox-access.js";
import { issueBankConfirmation, readBankConfirmation } from "../src/modules/beneficiaries/bank-confirmation.js";

const hostedEnv = {
  NODE_ENV: "production",
  WEB_ORIGIN: "https://paysplit.example",
  SUPABASE_URL: "https://sandbox.supabase.example",
  MONNIFY_SANDBOX_ADMIN_EMAIL: "operator@example.com",
  PAYSPLIT_HOSTED_SANDBOX: "true",
  SUPABASE_SECRET_KEY: "fixture-service-key",
  BENEFICIARY_LOOKUP_SECRET: "",
  PAYSTACK_TEST_SECRET_KEY: "",
};

const account: Account = { id: "operator", email: "Operator@example.com", firstName: "", lastName: "" };
const sample = { bankCode: paystackSandboxAccount.bank.code, accountNumber: paystackSandboxAccount.accountNumber };

test("a hosted sandbox requires explicit opt-in and HTTPS, with admin access limited to the configured account", (context) => {
  context.mock.property(process, "env", { ...hostedEnv, PAYSPLIT_HOSTED_SANDBOX: "" });
  assert.equal(isSandboxEnabled(), false);
  assert.equal(isSandboxAdmin(account), false);

  process.env.PAYSPLIT_HOSTED_SANDBOX = "true";
  assert.equal(isSandboxEnabled(), true);
  assert.equal(isSandboxAdmin(account), true);
  assert.equal(isSandboxAdmin({ ...account, email: "customer@example.com" }), false);

  delete process.env.NODE_ENV;
  assert.equal(isSandboxEnabled(), true, "Render may leave NODE_ENV unset");
  assert.equal(isSandboxAdmin(account), true);
  process.env.NODE_ENV = "production";

  process.env.WEB_ORIGIN = "http://paysplit.example";
  assert.equal(isSandboxEnabled(), false);
  assert.equal(isSandboxAdmin(account), false);

  process.env.NODE_ENV = "development";
  process.env.WEB_ORIGIN = "http://localhost:3000";
  process.env.SUPABASE_URL = "http://127.0.0.1:54321";
  assert.equal(isSandboxAdmin(account), true);
});

test("the hosted sandbox can save an owner-bound Paystack sample without calling Paystack", async (context) => {
  context.mock.property(process, "env", { ...hostedEnv });
  const fetch = context.mock.method(globalThis, "fetch", () => {
    throw new Error("A sample account must not call Paystack.");
  });

  assert.deepEqual(await listNigerianBanks(), [paystackSandboxAccount.bank]);
  const accountDetails = await resolveNigerianAccount(sample);
  assert.deepEqual(accountDetails, { bankName: "Paystack Test Bank", accountName: "Paystack Test Recipient" });
  const confirmation = issueBankConfirmation(account.id, sample, accountDetails);
  assert.deepEqual(readBankConfirmation(account.id, sample, confirmation), accountDetails);
  assert.throws(() => readBankConfirmation("other-customer", sample, confirmation), (error: unknown) =>
    error instanceof ApiError && error.code === "BANK_CHECK_REQUIRED");
  await assert.rejects(resolveNigerianAccount({ ...sample, accountNumber: "1000000002" }), (error: unknown) =>
    error instanceof ApiError && error.code === "BANK_ACCOUNT_UNVERIFIED");

  process.env.PAYSPLIT_HOSTED_SANDBOX = "false";
  await assert.rejects(listNigerianBanks(), (error: unknown) =>
    error instanceof ApiError && error.code === "BANK_LOOKUP_UNAVAILABLE");
  assert.throws(() => issueBankConfirmation(account.id, sample, accountDetails), (error: unknown) =>
    error instanceof ApiError && error.status === 503);
  assert.equal(fetch.mock.callCount(), 0);
});
