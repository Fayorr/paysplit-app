import type { SandboxHistoryEntry, SplitStatus, TransferStatus } from "@paysplit/contracts/monnify-sandbox";

export const activityCategory = {
  deposit: "Salary received",
  wallet: "Wallet allocation",
  beneficiary: "Beneficiary transfer",
  split: "Salary split",
} as const;

const lagosDateTime = new Intl.DateTimeFormat("en-NG", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos",
});

export function formatActivityDate(timestamp: string) {
  return lagosDateTime.format(new Date(timestamp));
}

export const transferStatusLabel: Record<TransferStatus, string> = {
  pending: "Pending",
  processing: "Processing",
  retrying: "Retrying",
  successful: "Successful",
  failed: "Failed",
  reversed: "Returned to salary",
};

export function activityCategoryLabel(entry: SandboxHistoryEntry) {
  if (entry.kind === "split") return entry.trigger === "automatic" ? "Automatic split" : "Manual split";
  if (entry.kind === "deposit" && entry.source === "admin_test") return "Salary received (test pay-in)";
  return activityCategory[entry.kind];
}

export const statusLabel: Record<TransferStatus | SplitStatus, string> = {
  ...transferStatusLabel,
  partially_completed: "Partially completed",
};

/** FR-19: a split's status follows its allocations and the transfers they started. */
export function activityStatus(entry: SandboxHistoryEntry) {
  return statusLabel[entry.status ?? "successful"];
}

export function hasReceipt(entry: SandboxHistoryEntry) {
  return entry.kind !== "split" && (entry.status ?? "successful") === "successful";
}
