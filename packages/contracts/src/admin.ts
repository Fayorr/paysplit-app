import { z } from "zod";

import type { Account } from "./auth.js";
import type { Beneficiary } from "./beneficiaries.js";
import type { IdentityVerificationProgress } from "./identity-verification.js";
import type { SandboxAccount, SandboxLedger, SandboxSplitResult, TransferStatus } from "./monnify-sandbox.js";
import type { SplitRule } from "./split-rules.js";
import type { Wallet } from "./wallets.js";

export const adminProfileSchema = z.strictObject({
  firstName: z.string().trim().min(1, "Enter your first name.").max(100),
  lastName: z.string().trim().min(1, "Enter your last name.").max(100),
  phone: z.string().trim().regex(/^(?:\+[1-9]\d{7,14})?$/, "Use an international phone number such as +2348012345678."),
});

export type AdminProfileInput = z.infer<typeof adminProfileSchema>;
export type AdminAccount = Account & { createdAt: string; phone: string };
export type AdminUser = {
  account: Account;
  joinedAt: string;
  emailVerified: boolean;
  country: string | null;
  verification: IdentityVerificationProgress["stage"] | "unavailable";
  salaryAccount: SandboxAccount | null;
  payday: number | null;
  monthlySalaryMinor: number | null;
  totalReceivedMinor: number;
};

export type AdminSalaryReceiptSource = "monnify" | "simulated";

export type AdminSalaryReceipt = {
  reference: string;
  source: AdminSalaryReceiptSource;
  userId: string | null;
  amountMinor: number;
  verifiedAt: string;
};

export type AdminOverview = {
  users: AdminUser[];
  confirmedSalaryMinor: number;
  receipts: AdminSalaryReceipt[];
};

export type AdminUserDetails = {
  user: AdminUser;
  phoneLastFour: string | null;
  wallets: Wallet[];
  beneficiaries: Beneficiary[];
  rules: SplitRule[];
  receipts: AdminSalaryReceipt[];
  sandbox: SandboxLedger | null;
};

/**
 * Payday never moves money (PRD FR-08, §9.1). The check reports, per customer, whether this month's
 * confirmed salary has arrived, is still awaited, or the payday has not been reached.
 */
export type PaydayRunStatus = "received" | "awaited" | "not_due" | "skipped" | "failed";
export type PaydayRunReason = "no_sandbox_account" | "no_payday" | "kyc_incomplete" | "error";

export type PaydayRunResult = {
  userId: string;
  email: string;
  period: string | null;
  expectedOn: string | null;
  nextExpectedOn: string | null;
  status: PaydayRunStatus;
  reason: PaydayRunReason | null;
  receivedMinor: number;
};

export type PaydayRunSummary = {
  ranAt: string;
  received: number;
  awaited: number;
  notDue: number;
  skipped: number;
  failed: number;
  transfersChecked: number;
  results: PaydayRunResult[];
};

export type AdminPayIn = {
  depositId: string;
  userId: string;
  adminId: string;
  amountMinor: number;
  providerReference: string;
  status: "confirmed" | "split" | "no_split" | "failed";
  result: SandboxSplitResult | null;
  /** Latest status of each beneficiary transfer the split started, keyed by movement id. */
  transferStatuses: Record<string, TransferStatus>;
  detail: string | null;
  createdAt: string;
};

export type AdminPayInResult = SandboxLedger & {
  payIn: {
    depositId: string;
    providerReference: string;
    amountMinor: number;
    status: AdminPayIn["status"];
    adminId: string;
    createdAt: string;
    split: {
      status: "split" | "no_active_rules" | "no_fundable_rules" | "cycle_already_split" | "failed";
      result: SandboxSplitResult | null;
      detail: string | null;
      transferStatuses?: Record<string, TransferStatus>;
    };
  };
};

export type AuditEntry = {
  id: number;
  actorId: string | null;
  userId: string | null;
  action: string;
  targetId: string | null;
  detail: Record<string, unknown>;
  createdAt: string;
};

