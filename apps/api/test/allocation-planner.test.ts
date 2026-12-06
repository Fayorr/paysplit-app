import assert from "node:assert/strict";
import { test } from "node:test";

import type { SplitRule } from "@paysplit/contracts/split-rules";

import { planAllocations } from "../src/modules/split-rules/allocation-planner.js";

const createdAt = "2026-12-06T08:00:00.001+00:00";

function fixed(id: string, amountMinor: number, priority: SplitRule["priority"], date = createdAt): SplitRule {
  return { walletId: id, name: id, allocation: { method: "fixed", amountMinor }, priority, createdAt: date, status: "draft" };
}

function percentage(id: string, basisPoints: number, priority: SplitRule["priority"]): SplitRule {
  return { beneficiaryId: id, name: id, allocation: { method: "percentage", basisPoints }, priority, createdAt, status: "draft" };
}

test("percentages use the original salary and a skipped allocation leaves funds for later rules", () => {
  const preview = planAllocations([
    fixed("later-wallet", 1_000, 4), fixed("first-wallet", 6_000, 1),
    percentage("covered-transfer", 2_500, 2), fixed("too-large", 2_000, 3),
  ], 10_000, ({ id }) => id);

  assert.deepEqual(preview.allocations.map(({ requestedMinor, allocatedMinor, availableBeforeMinor, outcome }) =>
    [requestedMinor, allocatedMinor, availableBeforeMinor, outcome]), [
    [6_000, 6_000, 10_000, "planned"],
    [2_500, 2_500, 4_000, "planned"],
    [2_000, 0, 1_500, "insufficient_funds"],
    [1_000, 1_000, 1_500, "planned"],
  ]);
  assert.equal(preview.allocatedMinor + preview.remainingMinor, 10_000);
  assert.equal(preview.remainingMinor, 500);
});

test("equal priorities use creation order", () => {
  const preview = planAllocations([
    fixed("newer", 100, 1, "2026-12-06T08:00:00.002+00:00"),
    percentage("older", 10_000, 1),
  ], 100, ({ id }) => id);
  assert.deepEqual(preview.allocations.map(({ destinationName, outcome }) => [destinationName, outcome]),
    [["older", "planned"], ["newer", "insufficient_funds"]]);
});

test("rounding is down to whole kobo and supports the largest exact amount", () => {
  const tiny = planAllocations([percentage("tiny", 9_999, 1)], 1, ({ id }) => id);
  assert.equal(tiny.allocations[0].outcome, "below_one_kobo");
  assert.equal(tiny.remainingMinor, 1);

  const large = planAllocations([percentage("large", 3_333, 1)], Number.MAX_SAFE_INTEGER, ({ id }) => id);
  const expected = BigInt(Number.MAX_SAFE_INTEGER) * 3_333n / 10_000n;
  assert.equal(large.allocatedMinor, Number(expected));
  assert.equal(large.allocatedMinor + large.remainingMinor, Number.MAX_SAFE_INTEGER);
});
