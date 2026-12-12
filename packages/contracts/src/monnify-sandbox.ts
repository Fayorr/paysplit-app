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
  source?: "monnify" | "admin_test" | null;
  status?: TransferStatus;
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
/**
 * depositId names the split run: a salary deposit, or (basis "balance") the salary account balance
 * when every deposit has already been split.
 */
type SandboxSplit = SplitPreview & { depositId: string; depositAt: string; availableMinor: number; basis?: "deposit" | "balance" };
export type SandboxSplitReview = SandboxSplit & Pick<SandboxSplitConfirmation, "reviewToken">;
export type SandboxSplitResult = SandboxSplit & {
  executedAt: string;
  trigger?: "manual" | "automatic";
  movementIds?: Record<string, string>;
};

const historyKinds = ["deposit", "wallet", "beneficiary", "split"] as const;
export const transferStatuses = ["pending", "processing", "retrying", "successful", "failed", "reversed"] as const;
export type TransferStatus = typeof transferStatuses[number];
/** FR-19 overall split status, derived from its allocations and the transfers they started. */
export type SplitStatus = "pending" | "successful" | "partially_completed" | "failed";
export type SplitOutcome = {
  status: SplitStatus;
  deliveredMinor: number;
  transferStatuses: Record<string, TransferStatus | "skipped">;
};
type SandboxHistoryKind = typeof historyKinds[number];

export const sandboxHistoryQuerySchema = z.strictObject({
  kind: z.enum(historyKinds).optional(),
  walletId: z.uuid().optional(),
  query: z.string().trim().max(120).optional(),
  beforeAt: z.iso.datetime({ offset: true }).optional(),
  beforeKind: z.enum(historyKinds).optional(),
  beforeId: z.uuid().optional(),
  status: z.enum([...transferStatuses, "partially_completed"]).optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
}).refine(({ beforeAt, beforeKind, beforeId }) =>
  (!beforeAt && !beforeKind && !beforeId) || Boolean(beforeAt && beforeKind && beforeId),
  { message: "Enter a complete activity cursor." });

export type SandboxHistoryQuery = z.infer<typeof sandboxHistoryQuerySchema>;
export type SandboxHistoryCursor = Required<Pick<SandboxHistoryQuery, "beforeAt" | "beforeKind" | "beforeId">>;

export type SandboxHistoryEntry = {
  id: string;
  kind: SandboxHistoryKind;
  createdAt: string;
  destinationName: string;
  amountMinor: number;
  split: (SandboxSplitResult & { outcome?: SplitOutcome }) | null;
  status?: TransferStatus | SplitStatus;
  providerReference?: string | null;
  source?: "monnify" | "admin_test" | null;
  trigger?: "manual" | "automatic" | null;
};

export type SandboxHistoryPage = {
  entries: SandboxHistoryEntry[];
  nextCursor: SandboxHistoryCursor | null;
};

export type SandboxCashFlow = {
  month: string;
  depositedMinor: number;
  walletMinor: number;
  beneficiaryMinor: number;
};

export type SandboxFinancialSummary = Omit<SandboxCashFlow, "month"> & {
  salaryBalanceMinor: number;
  pendingPayoutMinor?: number;
  splitAllocatedMinor: number;
  months: SandboxCashFlow[];
  recentActivity: SandboxHistoryEntry[];
};

export type SandboxInsights = {
  isAdmin: boolean;
  summary: SandboxFinancialSummary | null;
};

export type BeneficiaryTransfer = {
  id: string;
  beneficiaryId: string;
  beneficiaryName: string;
  bankName: string;
  accountLastFour: string;
  amountMinor: number;
  status: TransferStatus;
  attempts: number;
  provider: string;
  providerReference: string | null;
  providerStatus: string | null;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
  settledAt: string | null;
  canRetry: boolean;
  canReturn: boolean;
};

export type BeneficiaryTransferAttempt = {
  attempt: number;
  reference: string;
  status: "sent" | "uncertain" | "successful" | "failed";
  providerStatus: string | null;
  detail: string | null;
  createdAt: string;
  updatedAt: string;
};

export type BeneficiaryTransferDetail = BeneficiaryTransfer & { history: BeneficiaryTransferAttempt[] };

export const notificationPreferencesSchema = z.strictObject({
  salaryReceived: z.boolean(),
  disbursementReceipts: z.boolean(),
  monthlySummary: z.boolean(),
});

export type NotificationPreferences = z.infer<typeof notificationPreferencesSchema>;

export const statementQuerySchema = z.strictObject({
  from: z.iso.date(),
  to: z.iso.date(),
}).refine(({ from, to }) => from <= to, { message: "The start date must be before the end date." });

export type StatementQuery = z.infer<typeof statementQuerySchema>;
