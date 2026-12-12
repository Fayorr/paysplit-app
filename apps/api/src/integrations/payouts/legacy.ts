import type { PayoutProvider, ProviderTransferOutcome } from "./types.js";

export const legacyNotice = "This test transfer went through a payout provider PaySplit no longer uses, so it cannot be confirmed. "
  + "Retry it to send it through the current provider, or return it to the salary account.";

function retired(): ProviderTransferOutcome {
  return { kind: "failed", providerStatus: "PROVIDER_RETIRED", providerId: null, detail: legacyNotice };
}

/**
 * Attempts whose reference has no provider prefix were sent through an earlier sandbox payout rail that
 * has since been removed. Those were test-mode transfers, so PaySplit closes them as failed: the money
 * stays held for the transfer, and a retry goes out through the active provider with a new reference.
 */
export const legacyProvider: PayoutProvider = {
  id: "legacy",
  label: "Retired payout provider",
  isConfigured: () => true,
  reference: (base) => base,
  sendTransfer: async () => retired(),
  findTransfer: async () => retired(),
  availableBalanceMinor: async () => null,
  ignoresBalance: () => true,
};
