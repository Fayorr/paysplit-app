import { monnifyPrefix, monnifyProvider } from "../monnify/disbursements.js";
import { legacyProvider } from "./legacy.js";
import { simulatedPrefix, simulatedProvider } from "./simulated.js";
import type { PayoutProvider } from "./types.js";

/**
 * The rail new payouts use: PAYOUT_PROVIDER=monnify (default) or simulated.
 * Switching it never moves an attempt already sent: each attempt is reconciled with the provider
 * its reference names.
 */
export function activePayoutProvider(): PayoutProvider {
  return process.env.PAYOUT_PROVIDER?.trim().toLowerCase() === "simulated" ? simulatedProvider : monnifyProvider;
}

/** The provider that owns an attempt reference, read from its prefix. */
export function providerForReference(reference: string): PayoutProvider {
  if (reference.startsWith(simulatedPrefix)) return simulatedProvider;
  if (reference.startsWith(monnifyPrefix)) return monnifyProvider;
  return legacyProvider;
}

/** True when a provider failed a transfer only because the payout balance was too low. */
export function isInsufficientBalance(detail: string | null | undefined) {
  return /insufficient (funds|balance)/i.test(detail ?? "");
}

export type { PayoutProvider, PayoutProviderId, ProviderTransferOutcome, TransferInstruction } from "./types.js";
