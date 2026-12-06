import assert from "node:assert/strict";
import { test } from "node:test";

import { projectPayday } from "../src/modules/salary-preferences/payday-calendar.js";

test("uses the last calendar day in months shorter than the chosen payday", () => {
  assert.equal(projectPayday(31, new Date("2026-02-01T12:00:00Z")).nextDate, "2026-02-28");
  assert.equal(projectPayday(31, new Date("2028-02-01T12:00:00Z")).nextDate, "2028-02-29");
  assert.equal(projectPayday(31, new Date("2026-04-01T12:00:00Z")).nextDate, "2026-04-30");
});

test("includes payday itself and rolls over to the next month after payday", () => {
  assert.deepEqual(projectPayday(25, new Date("2026-12-25T12:00:00Z")), {
    dayOfMonth: 25,
    nextDate: "2026-12-25",
    currentMonthPaydayReached: true,
  });
  assert.equal(projectPayday(25, new Date("2026-12-26T12:00:00Z")).nextDate, "2027-01-25");
});

test("uses midnight in Lagos when determining the current calendar date", () => {
  const beforeMidnight = projectPayday(15, new Date("2026-02-14T22:59:59Z"));
  assert.equal(beforeMidnight.currentMonthPaydayReached, false);
  const afterMidnight = projectPayday(15, new Date("2026-02-14T23:00:00Z"));
  assert.equal(afterMidnight.currentMonthPaydayReached, true);
  assert.equal(afterMidnight.nextDate, "2026-02-15");
});
