import { flutterwaveProvider } from "../flutterwave/transfers.js";
import { monnifyPrefix, monnifyProvider } from "../monnify/disbursements.js";
import { simulatedPrefix, simulatedProvider } from "./simulated.js";
import type { PayoutProvider, PayoutProviderId } from "./types.js";

const providers: Record<PayoutProviderId, PayoutProvider> = {
  flutterwave: flutterwaveProvider,
  monnify: monnifyProvider,
  simulated: simulatedProvider,
};

/**
 * The rail new payouts use: PAYOUT_PROVIDER=flutterwave (default), monnify or simulated.
 * Switching it never moves an attempt already sent: each attempt is reconciled with the provider
 * its reference names.
 */
export function activePayoutProvider(): PayoutProvider {
  const chosen = process.env.PAYOUT_PROVIDER?.trim().toLowerCase();
  return chosen && chosen in providers ? providers[chosen as PayoutProviderId] : flutterwaveProvider;
}

/** The provider that owns an attempt reference, read from its prefix. */
export function providerForReference(reference: string): PayoutProvider {
  if (reference.startsWith(simulatedPrefix)) return simulatedProvider;
  if (reference.startsWith(monnifyPrefix)) return monnifyProvider;
  return flutterwaveProvider;
}

export type { PayoutProvider, PayoutProviderId, ProviderTransferOutcome, TransferInstruction } from "./types.js";
