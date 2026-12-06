import assert from "node:assert/strict";
import { test } from "node:test";

import { ApiError } from "../src/middleware/api-errors.js";
import { issueBankConfirmation, readBankConfirmation } from "../src/modules/beneficiaries/bank-confirmation.js";

process.env.BENEFICIARY_LOOKUP_SECRET = "12".repeat(32);

const input = { bankCode: "033", accountNumber: "0000000000" };
const result = { bankName: "Test bank", accountName: "Test account" };
const rejected = (error: unknown) => error instanceof ApiError && error.code === "BANK_CHECK_REQUIRED";

test("a bank lookup confirmation is specific to the signed-in customer and verified account", () => {
  const confirmation = issueBankConfirmation("customer-1", input, result);
  assert.deepEqual(readBankConfirmation("customer-1", input, confirmation), result);
  assert.throws(() => readBankConfirmation("customer-2", input, confirmation), rejected);
  assert.throws(() => readBankConfirmation("customer-1", { ...input, bankCode: "044" }, confirmation), rejected);
  assert.throws(() => readBankConfirmation("customer-1", { ...input, accountNumber: "1000000000" }, confirmation), rejected);
  assert.throws(() => readBankConfirmation("customer-1", input, "forged.token"), rejected);
});

test("expired confirmations require a new lookup", (context) => {
  const now = context.mock.method(Date, "now", () => 0);
  const confirmation = issueBankConfirmation("customer-1", input, result);
  now.mock.mockImplementation(() => 10 * 60 * 1000);
  assert.throws(() => readBankConfirmation("customer-1", input, confirmation), rejected);
});
