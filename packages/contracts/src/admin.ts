import { z } from "zod";

import type { Account } from "./auth.js";
import type { Beneficiary } from "./beneficiaries.js";
import type { IdentityVerificationProgress } from "./identity-verification.js";
import type { SandboxAccount, SandboxLedger } from "./monnify-sandbox.js";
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

export type PaydayRunStatus = "split" | "funded" | "skipped" | "failed";
export type PaydayRunReason =
  | "no_sandbox_account" | "no_payday" | "no_salary" | "before_payday" | "kyc_incomplete" | "already_processed"
  | "no_active_rules" | "no_fundable_rules" | "balance_limit" | "split_failed" | "error";

export type PaydayRunResult = {
  userId: string;
  email: string;
  period: string | null;
  status: PaydayRunStatus;
  reason: PaydayRunReason | null;
  depositId: string | null;
  amountMinor: number | null;
};

export type PaydayRunSummary = {
  ranAt: string;
  funded: number;
  split: number;
  skipped: number;
  failed: number;
  results: PaydayRunResult[];
};
