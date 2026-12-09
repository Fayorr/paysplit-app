import { createHash } from "node:crypto";

const lagosCalendar = new Intl.DateTimeFormat("en-NG", {
  timeZone: "Africa/Lagos", year: "numeric", month: "numeric", day: "numeric",
});

// Fixed namespace so each customer and month always maps to the same deposit id.
const paydayNamespace = "6f2b7c1e-9a4d-4e8b-b3f5-2c7d9e1a0b42";

export type LagosDate = { year: number; month: number; day: number };

export function lagosDate(now: Date): LagosDate {
  const parts = lagosCalendar.formatToParts(now);
  const value = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)?.value);
  return { year: value("year"), month: value("month"), day: value("day") };
}

/** The payday for a month, moved to the month's last day when the month is shorter (e.g. 31 → 28 Feb). */
export function paydayForMonth(year: number, month: number, dayOfMonth: number) {
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return Math.min(dayOfMonth, lastDay);
}

export function paydayPeriod({ year, month }: Pick<LagosDate, "year" | "month">) {
  return `${year}-${String(month).padStart(2, "0")}`;
}

/** Returns the salary period to process when today in Lagos is on or after this month's payday, otherwise null. */
export function duePaydayPeriod(dayOfMonth: number, now: Date) {
  const today = lagosDate(now);
  return today.day >= paydayForMonth(today.year, today.month, dayOfMonth) ? paydayPeriod(today) : null;
}

/** A deterministic RFC 4122 version 5 UUID, so retries post the same ledger entry instead of a second deposit. */
export function paydayDepositId(userId: string, period: string) {
  return deterministicUuid(`payday:${userId}:${period}`);
}

/** RFC 4122 version 5 UUID of a name in PaySplit's fixed namespace. */
export function deterministicUuid(name: string) {
  const namespace = Buffer.from(paydayNamespace.replaceAll("-", ""), "hex");
  const hash = createHash("sha1").update(namespace).update(name).digest();
  hash[6] = (hash[6]! & 0x0f) | 0x50;
  hash[8] = (hash[8]! & 0x3f) | 0x80;
  const hex = hash.subarray(0, 16).toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
