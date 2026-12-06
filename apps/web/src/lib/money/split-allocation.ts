import type { WalletSplitSettings } from "@paysplit/contracts/split-rules";

import { formatNaira } from "./naira";

const percentage = new Intl.NumberFormat("en-NG", { maximumFractionDigits: 2 });

export function formatAllocation(allocation: WalletSplitSettings["allocation"]) {
  return allocation.method === "fixed"
    ? formatNaira(allocation.amountMinor)
    : `${percentage.format(allocation.basisPoints / 100)}%`;
}

export function parseBasisPoints(value: string) {
  const input = value.trim();
  if (!/^\d{1,3}(?:\.\d{1,2})?$/.test(input)) {
    throw new Error("Enter a percentage with up to two decimal places.");
  }
  const [whole, fraction = ""] = input.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}
