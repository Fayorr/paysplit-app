import assert from "node:assert/strict";
import { test } from "node:test";

import type { Account } from "@paysplit/contracts/auth";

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
};

const account: Account = { id: "operator", email: "Operator@example.com", firstName: "", lastName: "" };
const sample = { bankCode: "058", accountNumber: "0123456789" };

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

test("a bank confirmation is bound to the customer who verified the account", (context) => {
  context.mock.property(process, "env", { ...hostedEnv });
  const accountDetails = { bankName: "Guaranty Trust Bank", accountName: "Test Payee" };
  const confirmation = issueBankConfirmation(account.id, sample, accountDetails);
  assert.deepEqual(readBankConfirmation(account.id, sample, confirmation), accountDetails);
  assert.throws(() => readBankConfirmation("other-customer", sample, confirmation), (error: unknown) =>
    error instanceof ApiError && error.code === "BANK_CHECK_REQUIRED");

  process.env.PAYSPLIT_HOSTED_SANDBOX = "false";
  assert.throws(() => issueBankConfirmation(account.id, sample, accountDetails), (error: unknown) =>
    error instanceof ApiError && error.status === 503);
});
