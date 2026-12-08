import { z } from "zod";

import type { SplitPreview } from "./split-rules.js";

export const sandboxAccountSchema = z.strictObject({
  reference: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/, "Enter a Monnify sandbox account reference."),
});

export const sandboxDepositSchema = z.strictObject({
  id: z.uuid(),
  amountMinor: z.int().positive("Enter an amount above ₦0.").max(1000000000, "Enter up to ₦10,000,000."),
});

export const sandboxDisbursementSchema = sandboxDepositSchema.extend({ beneficiaryId: z.uuid() });

export type SandboxAccountInput = z.infer<typeof sandboxAccountSchema>;
export type SandboxDepositInput = z.infer<typeof sandboxDepositSchema>;
export type SandboxDisbursementInput = z.infer<typeof sandboxDisbursementSchema>;

export type SandboxAccount = SandboxAccountInput & { bankName: string; accountLastFour: string };
export type SandboxMovement = {
  id: string;
  kind: "simulated_deposit" | "simulated_disbursement" | "simulated_wallet_allocation";
  amountMinor: number;
  beneficiaryName: string | null;
  walletName?: string | null;
  createdAt: string;
};
export type SandboxLedger = {
  account: SandboxAccount;
  balanceMinor: number;
  activity: SandboxMovement[];
};
export type SandboxOverview = {
  isAdmin: boolean;
  ledger: SandboxLedger | null;
};

export const sandboxSplitConfirmationSchema = z.strictObject({
  depositId: z.uuid(),
  reviewToken: z.string().regex(/^[a-f0-9]{64}$/),
});

export type SandboxSplitConfirmation = z.infer<typeof sandboxSplitConfirmationSchema>;
type SandboxSplit = SplitPreview & { depositId: string; depositAt: string; availableMinor: number };
export type SandboxSplitReview = SandboxSplit & Pick<SandboxSplitConfirmation, "reviewToken">;
export type SandboxSplitResult = SandboxSplit & { executedAt: string; movementIds: Record<string, string> };
