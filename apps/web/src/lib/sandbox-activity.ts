import type { SandboxHistoryEntry } from "@paysplit/contracts/monnify-sandbox";

export const activityCategory = {
  deposit: "Salary deposit",
  wallet: "Wallet allocation",
  beneficiary: "Beneficiary disbursement",
  split: "Manual split",
} as const;

const lagosDateTime = new Intl.DateTimeFormat("en-NG", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos",
});

export function formatActivityDate(timestamp: string) {
  return lagosDateTime.format(new Date(timestamp));
}

export function activityStatus(entry: SandboxHistoryEntry) {
  return entry.split?.allocations.some(({ outcome }) => outcome !== "planned") ? "Partially completed" : "Completed";
}
