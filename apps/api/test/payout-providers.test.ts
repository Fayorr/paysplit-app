import assert from "node:assert/strict";
import { test } from "node:test";

import { classifyMonnifyStatus, monnifyDestination, monnifyProvider } from "../src/integrations/monnify/disbursements.js";
import { activePayoutProvider, providerForReference } from "../src/integrations/payouts/providers.js";
import { simulatedProvider } from "../src/integrations/payouts/simulated.js";
import { attemptReference, waitingForFundsMessage } from "../src/modules/payouts/payout.service.js";

function withEnv(values: Record<string, string | undefined>, run: () => void | Promise<void>) {
  const saved = Object.fromEntries(Object.keys(values).map((key) => [key, process.env[key]]));
  const apply = (next: Record<string, string | undefined>) => {
    for (const [key, value] of Object.entries(next)) if (value === undefined) delete process.env[key]; else process.env[key] = value;
  };
  apply(values);
  return Promise.resolve(run()).finally(() => apply(saved));
}

const transfer = "3b9f1fe9-5fe0-4bc3-9c93-282cd378c37c";

test("Monnify is the payout rail unless PAYOUT_PROVIDER picks the simulated one", () => withEnv({ PAYOUT_PROVIDER: undefined }, () => {
  assert.equal(activePayoutProvider().id, "monnify");
  process.env.PAYOUT_PROVIDER = "Simulated";
  assert.equal(activePayoutProvider().id, "simulated");
  process.env.PAYOUT_PROVIDER = "unknown-rail";
  assert.equal(activePayoutProvider().id, "monnify");
}));

test("each attempt reference names its provider, so open attempts are reconciled where they were sent", () =>
  withEnv({ PAYOUT_PROVIDER: undefined }, () => {
    const monnify = attemptReference(transfer, 1);
    const simulated = attemptReference(transfer, 1, simulatedProvider);
    assert.equal(monnify, "MNFYD_PS_3b9f1fe95fe04bc39c93282cd378c37c_A1");
    assert.equal(simulated, "SIM_PS_3b9f1fe95fe04bc39c93282cd378c37c_A1");
    // Switching the active rail never changes who owns an attempt already sent.
    process.env.PAYOUT_PROVIDER = "simulated";
    assert.equal(providerForReference(monnify).id, "monnify");
    assert.equal(providerForReference(simulated).id, "simulated");
    assert.equal(attemptReference(transfer, 2), "SIM_PS_3b9f1fe95fe04bc39c93282cd378c37c_A2");
  }));

test("attempts from a retired payout rail close as failed so they can be retried or returned", async () => {
  const legacy = providerForReference("PS_3b9f1fe95fe04bc39c93282cd378c37c_A1");
  assert.equal(legacy.id, "legacy");
  const found = await legacy.findTransfer("PS_3b9f1fe95fe04bc39c93282cd378c37c_A1");
  assert.equal(found?.kind, "failed");
  assert.match(found?.detail ?? "", /Retry it/);
});

test("the simulated rail credits every transfer and says no real money moved", async () => {
  const sent = await simulatedProvider.sendTransfer({
    reference: "SIM_PS_x_A1", bankCode: "058", accountNumber: "0123456789", accountName: "Ada", amountMinor: 500000, narration: "test",
  });
  assert.equal(sent.kind, "successful");
  assert.equal(sent.providerStatus, "SIMULATED_SUCCESS");
  assert.match(sent.detail ?? "", /No real money moved/);
  assert.equal((await simulatedProvider.findTransfer("SIM_PS_x_A1"))?.kind, "successful");
  assert.equal(simulatedProvider.ignoresBalance(), true);
});

test("Monnify statuses: only SUCCESS settles, OTP approval waits, expiry and reversal fail", () => {
  assert.equal(classifyMonnifyStatus("SUCCESS", "MFDS1", null).kind, "successful");
  assert.equal(classifyMonnifyStatus("COMPLETED", "MFDS1", null).kind, "successful");
  for (const status of ["FAILED", "REVERSED", "EXPIRED"]) assert.equal(classifyMonnifyStatus(status, null, null).kind, "failed");
  const otp = classifyMonnifyStatus("PENDING_AUTHORIZATION", null, null);
  assert.equal(otp.kind, "processing");
  assert.match(otp.detail ?? "", /^Waiting for Monnify OTP approval/);
  assert.equal(classifyMonnifyStatus("OTP_EMAIL_DISPATCH_FAILED", null, null).providerStatus, "PENDING_AUTHORIZATION");
  assert.equal(classifyMonnifyStatus("IN_PROGRESS", null, null).kind, "processing");
});

test("Monnify needs test keys and a disbursement wallet before it is used", () => withEnv({
  MONNIFY_TEST_API_KEY: "MK_TEST_ABC123", MONNIFY_TEST_SECRET_KEY: "secret", MONNIFY_TEST_WALLET_ACCOUNT_NUMBER: undefined,
}, () => {
  assert.equal(monnifyProvider.isConfigured(), false);
  process.env.MONNIFY_TEST_WALLET_ACCOUNT_NUMBER = "1234567890";
  assert.equal(monnifyProvider.isConfigured(), true);
  process.env.MONNIFY_TEST_API_KEY = "MK_PROD_ABC123";
  assert.equal(monnifyProvider.isConfigured(), false);
}));

test("Monnify pays the saved beneficiary unless a sandbox destination is set", () => withEnv({ MONNIFY_SANDBOX_DESTINATION: undefined }, () => {
  // The test-only bank code never resolves at Monnify, so they need a sandbox destination.
  assert.equal(monnifyDestination("001", "1000000001"), null);
  assert.deepEqual(monnifyDestination("058", "0111946768"), { bankCode: "058", accountNumber: "0111946768" });
  process.env.MONNIFY_SANDBOX_DESTINATION = "058:0111946768";
  assert.deepEqual(monnifyDestination("001", "1000000001"), { bankCode: "058", accountNumber: "0111946768" });
}));

test("waiting-for-funds names the provider whose balance is short", () => {
  assert.match(waitingForFundsMessage(0, 500000, "Monnify"), /^Waiting for funds: the Monnify payout balance is ₦0\.00/);
});
