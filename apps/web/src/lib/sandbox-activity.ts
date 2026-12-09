import type { SandboxHistoryEntry, TransferStatus } from "@paysplit/contracts/monnify-sandbox";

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

/** FR-19 overall status: a split with a skipped rule is partially completed. Transfers carry their own status. */
export function activityStatus(entry: SandboxHistoryEntry) {
  if (entry.kind === "split") {
    return entry.split?.allocations.some(({ outcome }) => outcome !== "planned") ? "Partially completed" : "Successful";
  }
  return transferStatusLabel[entry.status ?? "successful"];
}

export function hasReceipt(entry: SandboxHistoryEntry) {
  return entry.kind !== "split" && (entry.status ?? "successful") === "successful";
}
