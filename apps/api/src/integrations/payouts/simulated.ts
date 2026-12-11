import type { PayoutProvider, ProviderTransferOutcome } from "./types.js";

/** Every simulated reference carries this prefix, so the transfer and receipt say it was simulated. */
export const simulatedPrefix = "SIM_";
export const simulatedNotice = "Simulated payout: PaySplit marked the beneficiary as credited. No real money moved.";

function credited(reference: string): ProviderTransferOutcome {
  return { kind: "successful", providerStatus: "SIMULATED_SUCCESS", providerId: reference, detail: simulatedNotice };
}

/**
 * A stand-in payout rail for demos when no real sandbox can pay out (empty Flutterwave test wallet,
 * Monnify disbursements awaiting approval). It answers every transfer as credited, so statuses, the
 * ledger, receipts and notifications follow the normal success path. Select it with
 * PAYOUT_PROVIDER=simulated.
 */
export const simulatedProvider: PayoutProvider = {
  id: "simulated",
  label: "Simulated payout",
  isConfigured: () => true,
  reference: (base) => `${simulatedPrefix}${base}`,
  sendTransfer: async (instruction) => credited(instruction.reference),
  // A simulated transfer is credited the moment it is sent, so any reference it made is credited.
  findTransfer: async (reference) => credited(reference),
  availableBalanceMinor: async () => null,
  ignoresBalance: () => true,
};
