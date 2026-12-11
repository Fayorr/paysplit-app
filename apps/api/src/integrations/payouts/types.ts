/** What a provider call tells PaySplit about one transfer attempt. */
export type ProviderTransferOutcome =
  | { kind: "successful"; providerStatus: string; providerId: string | null; detail: string | null }
  | { kind: "failed"; providerStatus: string; providerId: string | null; detail: string | null }
  | { kind: "processing"; providerStatus: string; providerId: string | null; detail: string | null }
  /** Timeout, outage or unreadable answer: the attempt must be looked up before anything is retried. */
  | { kind: "uncertain"; providerStatus: string | null; providerId: null; detail: string };

export type TransferInstruction = {
  reference: string;
  bankCode: string;
  accountNumber: string;
  accountName: string;
  amountMinor: number;
  narration: string;
};

export type PayoutProviderId = "flutterwave" | "monnify" | "simulated";

/**
 * The payout port. Each adapter moves money for one rail; PaySplit's ledger, retries and
 * reconciliation stay the same whichever adapter is active.
 */
export type PayoutProvider = {
  id: PayoutProviderId;
  /** Name shown to customers, e.g. in "Waiting for funds" messages. */
  label: string;
  isConfigured(): boolean;
  /** Turns PaySplit's base reference (PS_<transfer>_A<n>) into the reference sent to this provider. */
  reference(base: string): string;
  /** Sends one attempt. A repeated reference must be treated by the provider as the same transfer. */
  sendTransfer(instruction: TransferInstruction): Promise<ProviderTransferOutcome>;
  /** Looks up an attempt by its reference. Null means the provider has no record of it. */
  findTransfer(reference: string): Promise<ProviderTransferOutcome | null>;
  /** The NGN payout balance in kobo, or null when unknown or not applicable. */
  availableBalanceMinor(): Promise<number | null>;
  /** True when the balance never gates sending (simulated or mock-success transfers). */
  ignoresBalance(): boolean;
};
