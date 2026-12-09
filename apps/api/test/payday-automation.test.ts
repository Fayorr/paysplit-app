import assert from "node:assert/strict";
import { test } from "node:test";

import { isCronAuthorized } from "../src/modules/payday-runs/payday-run.routes.js";
import { duePaydayPeriod, lagosDate, paydayDepositId, paydayForMonth } from "../src/modules/payday-runs/payday-schedule.js";

const userId = "3f1c2a8e-5b7d-4c9a-8e2f-1a2b3c4d5e6f";

test("payday is due on and after the chosen day in Lagos, not before", () => {
  assert.equal(duePaydayPeriod(25, new Date("2026-12-24T12:00:00Z")), null);
  assert.equal(duePaydayPeriod(25, new Date("2026-12-25T12:00:00Z")), "2026-12");
  assert.equal(duePaydayPeriod(25, new Date("2026-12-31T12:00:00Z")), "2026-12");
  assert.equal(duePaydayPeriod(1, new Date("2027-01-01T08:00:00Z")), "2027-01");
});

test("the Lagos calendar date decides the period near midnight", () => {
  // 23:30 UTC on 14 Feb is 00:30 on 15 Feb in Lagos.
  assert.deepEqual(lagosDate(new Date("2026-02-14T23:30:00Z")), { year: 2026, month: 2, day: 15 });
  assert.equal(duePaydayPeriod(15, new Date("2026-02-14T22:59:59Z")), null);
  assert.equal(duePaydayPeriod(15, new Date("2026-02-14T23:00:00Z")), "2026-02");
  // New Year in Lagos starts an hour before UTC.
  assert.equal(duePaydayPeriod(1, new Date("2026-12-31T23:30:00Z")), "2027-01");
});

test("paydays 29 to 31 move to the last day of shorter months", () => {
  assert.equal(paydayForMonth(2026, 2, 31), 28);
  assert.equal(paydayForMonth(2028, 2, 30), 29);
  assert.equal(paydayForMonth(2026, 4, 31), 30);
  assert.equal(paydayForMonth(2026, 1, 31), 31);
  assert.equal(duePaydayPeriod(31, new Date("2026-02-28T12:00:00Z")), "2026-02");
  assert.equal(duePaydayPeriod(30, new Date("2026-04-29T12:00:00Z")), null);
  assert.equal(duePaydayPeriod(30, new Date("2026-04-30T12:00:00Z")), "2026-04");
});

test("the payday deposit id is a stable UUIDv5 per customer and month", () => {
  const id = paydayDepositId(userId, "2026-12");
  assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(paydayDepositId(userId, "2026-12"), id);
  assert.notEqual(paydayDepositId(userId, "2027-01"), id);
  assert.notEqual(paydayDepositId("9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a", "2026-12"), id);
});

test("the cron endpoint accepts only the exact bearer secret", () => {
  const secret = "s3cret-value-for-tests";
  assert.equal(isCronAuthorized(`Bearer ${secret}`, secret), true);
  assert.equal(isCronAuthorized(`bearer ${secret}`, secret), true);
  assert.equal(isCronAuthorized(secret, secret), false);
  assert.equal(isCronAuthorized(`Bearer ${secret}x`, secret), false);
  assert.equal(isCronAuthorized("Bearer ", secret), false);
  assert.equal(isCronAuthorized(undefined, secret), false);
});

test("the internal payday route is hidden without a secret and rejects a wrong token", async () => {
  const { createApp } = await import("../src/app.js");
  const server = createApp().listen(0);
  const { port } = server.address() as { port: number };
  const call = (authorization?: string) => fetch(`http://127.0.0.1:${port}/internal/payday-runs`, {
    method: "POST", headers: authorization ? { authorization } : {},
  });
  const saved = process.env.PAYDAY_CRON_SECRET;
  try {
    delete process.env.PAYDAY_CRON_SECRET;
    assert.equal((await call("Bearer anything")).status, 404);
    process.env.PAYDAY_CRON_SECRET = "s3cret-value-for-tests";
    assert.equal((await call()).status, 401);
    assert.equal((await call("Bearer wrong")).status, 401);
  } finally {
    if (saved === undefined) delete process.env.PAYDAY_CRON_SECRET;
    else process.env.PAYDAY_CRON_SECRET = saved;
    server.close();
  }
});
