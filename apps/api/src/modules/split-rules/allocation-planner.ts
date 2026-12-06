import {
  compareSplitRules,
  splitDestination,
  type SplitPreview,
  type SplitPreviewAllocation,
  type SplitRule,
} from "@paysplit/contracts/split-rules";

export function planAllocations(rules: readonly SplitRule[], amountMinor: number, destinationName: (
  destination: SplitPreviewAllocation["destination"],
) => string): SplitPreview {
  let remainingMinor = amountMinor;
  const allocations = [...rules].sort(compareSplitRules).map((rule): SplitPreviewAllocation => {
    const requestedMinor = rule.allocation.method === "fixed"
      ? rule.allocation.amountMinor
      : Number(BigInt(amountMinor) * BigInt(rule.allocation.basisPoints) / 10_000n);
    const availableBeforeMinor = remainingMinor;
    const outcome = requestedMinor === 0 ? "below_one_kobo"
      : requestedMinor > availableBeforeMinor ? "insufficient_funds" : "planned";
    const allocatedMinor = outcome === "planned" ? requestedMinor : 0;
    remainingMinor -= allocatedMinor;

    const destination = splitDestination(rule);
    return {
      destination,
      destinationName: destinationName(destination),
      ruleName: rule.name,
      priority: rule.priority,
      requestedMinor,
      allocatedMinor,
      availableBeforeMinor,
      outcome,
    };
  });

  return { amountMinor, allocatedMinor: amountMinor - remainingMinor, remainingMinor, allocations };
}
