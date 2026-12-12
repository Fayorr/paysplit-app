import assert from "node:assert/strict";
import { test } from "node:test";

import { classifyStatus, isInsufficientBalance, payoutDestination, providerReference } from "../src/integrations/flutterwave/transfers.js";
import { renderPdf } from "../src/lib/pdf.js";
import { rateLimit } from "../src/middleware/rate-limit.js";
import { paydayStatus } from "../src/modules/payday-runs/payday-run.service.js";
import { attemptReference, waitingForFundsMessage } from "../src/modules/payouts/payout.service.js";
import { salaryDepositId } from "../src/modules/salary-intake/salary-intake.service.js";
import { formatMinor, plainMinor } from "../src/modules/statements/money.js";
import { statementCsv, statementReconciles, type Statement } from "../src/modules/statements/statement.service.js";

test("payday never counts as salary: only a confirmed payment marks the month as received", () => {
  // Payday on the 25th, checked on the 26th with nothing received: awaited, not split.
  assert.deepEqual(paydayStatus(25, new Date("2026-12-26T12:00:00Z"), 0),
    { status: "awaited", expectedOn: "2026-12-25", nextExpectedOn: "2026-12-25" });
  assert.equal(paydayStatus(25, new Date("2026-12-20T12:00:00Z"), 0).status, "not_due");
  assert.deepEqual(paydayStatus(31, new Date("2026-12-31T12:00:00Z"), 5000),
    { status: "received", expectedOn: "2026-12-31", nextExpectedOn: "2027-01-31" });
  assert.equal(paydayStatus(31, new Date("2027-02-28T12:00:00Z"), 0).expectedOn, "2027-02-28");
});

test("a provider payment reference always maps to the same deposit id", () => {
  const id = salaryDepositId("MNFY|20261209|000123");
  assert.equal(salaryDepositId("MNFY|20261209|000123"), id);
  assert.notEqual(salaryDepositId("MNFY|20261209|000124"), id);
  assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

test("each transfer attempt has its own stable idempotency reference", () => {
  const transfer = "3b9f1fe9-5fe0-4bc3-9c93-282cd378c37c";
  const saved = process.env.FLUTTERWAVE_SANDBOX_OUTCOME;
  delete process.env.FLUTTERWAVE_SANDBOX_OUTCOME;
  assert.equal(attemptReference(transfer, 1), "PS_3b9f1fe95fe04bc39c93282cd378c37c_A1");
  assert.equal(attemptReference(transfer, 1), attemptReference(transfer, 1));
  assert.notEqual(attemptReference(transfer, 2), attemptReference(transfer, 1));
  process.env.FLUTTERWAVE_SANDBOX_OUTCOME = "success";
  assert.equal(providerReference("PS_x_A1"), "PS_x_A1_PMCKDU_1");
  if (saved === undefined) delete process.env.FLUTTERWAVE_SANDBOX_OUTCOME; else process.env.FLUTTERWAVE_SANDBOX_OUTCOME = saved;
});

test("provider statuses map to settled, failed or still processing; nothing else is final", () => {
  assert.equal(classifyStatus("SUCCESSFUL", "1", null).kind, "successful");
  assert.equal(classifyStatus("FAILED", "1", "Account resolve failed.").kind, "failed");
  assert.equal(classifyStatus("NEW", "1", null).kind, "processing");
  assert.equal(classifyStatus("PENDING", "1", null).kind, "processing");
});

test("sandbox payouts go to the provider test account unless told to use the beneficiary", () => {
  const saved = process.env.FLUTTERWAVE_SANDBOX_DESTINATION;
  delete process.env.FLUTTERWAVE_SANDBOX_DESTINATION;
  assert.deepEqual(payoutDestination("001", "1000000001"), { bankCode: "044", accountNumber: "0690000040" });
  process.env.FLUTTERWAVE_SANDBOX_DESTINATION = "beneficiary";
  assert.deepEqual(payoutDestination("001", "1000000001"), { bankCode: "001", accountNumber: "1000000001" });
  if (saved === undefined) delete process.env.FLUTTERWAVE_SANDBOX_DESTINATION; else process.env.FLUTTERWAVE_SANDBOX_DESTINATION = saved;
});

test("money formatting is exact in kobo", () => {
  assert.equal(formatMinor(123456789), "₦1,234,567.89");
  assert.equal(formatMinor(5), "₦0.05");
  assert.equal(plainMinor(-1050), "-10.50");
});

test("statement CSV quotes cells, blocks formulas and states totals that reconcile", () => {
  const statement: Statement = {
    from: "2026-12-01", to: "2026-12-31", openingMinor: 10000, closingMinor: 60000, receivedMinor: 100000,
    walletMinor: 30000, beneficiaryMinor: 5000, heldMinor: 10000, reversedOutMinor: 8000, returnedMinor: 3000,
    entries: [{ id: "a", kind: "deposit", createdAt: "2026-12-02T10:00:00Z", destinationName: "=HYPERLINK(\"x\")", amountMinor: 100000, split: null }],
  };
  const csv = statementCsv(statement);
  assert.ok(csv.includes(`"'=HYPERLINK(""x"")"`));
  assert.ok(csv.includes(`"Closing salary balance","","","","","","600.00",""`));
  assert.ok(csv.includes(`"Sent to beneficiaries (confirmed)","","","","","","","50.00"`));
  assert.ok(statementReconciles(statement));
  assert.ok(!statementReconciles({ ...statement, heldMinor: 0 }));
});

test("the PDF writer produces a well-formed document with a cross-reference table", () => {
  const pdf = renderPdf(Array.from({ length: 120 }, (_, index) => ({ text: `Line ${index} (NGN 1,000.00)` })), { title: "Test" }).toString("latin1");
  assert.ok(pdf.startsWith("%PDF-1.4"));
  assert.ok(pdf.trimEnd().endsWith("%%EOF"));
  assert.match(pdf, /\/Count 3 /);
  const offset = Number(/startxref\n(\d+)/.exec(pdf)?.[1]);
  assert.equal(pdf.slice(offset, offset + 4), "xref");
});

test("the rate limiter rejects requests over the limit with 429", () => {
  const limiter = rateLimit({ name: "test", windowMs: 60_000, max: 2 });
  const headers: Record<string, string> = {};
  const response = { setHeader: (key: string, value: string) => { headers[key] = value; } };
  const results: unknown[] = [];
  for (let index = 0; index < 3; index += 1) {
    limiter({ ip: "203.0.113.9" } as never, response as never, (error?: unknown) => results.push(error));
  }
  assert.equal(results[0], undefined);
  assert.equal(results[1], undefined);
  assert.equal((results[2] as { status: number }).status, 429);
  assert.ok(Number(headers["Retry-After"]) > 0);
});

test("only a lack of payout balance marks a failed transfer for automatic retry", () => {
  assert.equal(isInsufficientBalance("DISBURSE FAILED: Insufficient funds in customer wallet"), true);
  assert.equal(isInsufficientBalance("Insufficient balance"), true);
  assert.equal(isInsufficientBalance("Account resolve failed."), false);
  assert.equal(isInsufficientBalance(null), false);
  assert.match(waitingForFundsMessage(1_000_000, 5_000_000), /₦10,000\.00, below this ₦50,000\.00 transfer/);
});
