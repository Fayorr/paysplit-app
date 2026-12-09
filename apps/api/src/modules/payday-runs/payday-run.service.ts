import type { PaydayRunResult, PaydayRunSummary } from "@paysplit/contracts/admin";

import { createSupabaseServiceClient } from "../../lib/supabase-service-client.js";
import { ApiError } from "../../middleware/api-errors.js";
import { isSandboxEnabled } from "../../middleware/sandbox-access.js";
import { listAuthUsers, listSalaryAccounts, type AdminDataClient } from "../admin/admin.repository.js";
import { reconcileOpenTransfers } from "../payouts/payout.service.js";
import { lagosDate, paydayForMonth, paydayPeriod } from "./payday-schedule.js";

let activeRun: Promise<PaydayRunSummary> | null = null;

async function readPaydays(client: AdminDataClient) {
  const paydays = new Map<string, number>();
  const size = 250;
  for (let offset = 0;; offset += size) {
    const result = await client.from("salary_preferences")
      .select("user_id, expected_payday").order("user_id").range(offset, offset + size - 1);
    if (result.error) throw new ApiError(503, "Could not load the saved paydays.");
    for (const row of result.data) if (row.expected_payday) paydays.set(row.user_id, row.expected_payday);
    if (result.data.length < size) return paydays;
  }
}

/** The first instant of a Lagos calendar month (Lagos is UTC+1 all year). */
function lagosMonthStart(year: number, month: number) {
  return new Date(Date.UTC(year, month - 1, 1, -1)).toISOString();
}

async function confirmedSalarySince(client: AdminDataClient, since: string) {
  const totals = new Map<string, number>();
  const { data, error } = await client.from("monnify_sandbox_ledger").select("user_id, amount_minor")
    .eq("kind", "simulated_deposit").gte("created_at", since);
  if (error) throw new ApiError(503, "Could not load the confirmed salary payments.");
  for (const row of data) totals.set(row.user_id, (totals.get(row.user_id) ?? 0) + Number(row.amount_minor));
  return totals;
}

function isoDate(year: number, month: number, day: number) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Pure status rule, exported for tests: payday is an estimate, only a confirmed payment counts. */
export function paydayStatus(dayOfMonth: number, now: Date, receivedMinor: number) {
  const today = lagosDate(now);
  const due = paydayForMonth(today.year, today.month, dayOfMonth);
  const expectedOn = isoDate(today.year, today.month, due);
  const nextYear = today.month === 12 ? today.year + 1 : today.year;
  const nextMonth = today.month === 12 ? 1 : today.month + 1;
  const following = isoDate(nextYear, nextMonth, paydayForMonth(nextYear, nextMonth, dayOfMonth));
  if (receivedMinor > 0) return { status: "received" as const, expectedOn, nextExpectedOn: following };
  if (today.day < due) return { status: "not_due" as const, expectedOn, nextExpectedOn: expectedOn };
  return { status: "awaited" as const, expectedOn, nextExpectedOn: expectedOn };
}

async function runPaydayCheckNow(now: Date): Promise<PaydayRunSummary> {
  if (!isSandboxEnabled()) throw new ApiError(403, "Payday checks run only in an enabled PaySplit sandbox.");

  const client = createSupabaseServiceClient();
  const today = lagosDate(now);
  const [users, accounts, paydays, received] = await Promise.all([
    listAuthUsers(client), listSalaryAccounts(client), readPaydays(client),
    confirmedSalarySince(client, lagosMonthStart(today.year, today.month)),
  ]);
  const period = paydayPeriod(today);
  const results: PaydayRunResult[] = users.map((user) => {
    const base = { userId: user.id, email: user.email ?? "", period, receivedMinor: received.get(user.id) ?? 0 };
    const payday = paydays.get(user.id);
    if (!accounts.has(user.id)) return { ...base, status: "skipped", reason: "no_sandbox_account", expectedOn: null, nextExpectedOn: null };
    if (!payday) return { ...base, status: "skipped", reason: "no_payday", expectedOn: null, nextExpectedOn: null };
    return { ...base, ...paydayStatus(payday, now, base.receivedMinor), reason: null };
  });

  // The same daily trigger reconciles beneficiary transfers left pending or uncertain.
  const { checked } = await reconcileOpenTransfers().catch(() => ({ checked: 0 }));
  const count = (status: PaydayRunResult["status"]) => results.filter((result) => result.status === status).length;
  const summary: PaydayRunSummary = {
    ranAt: now.toISOString(), received: count("received"), awaited: count("awaited"), notDue: count("not_due"),
    skipped: count("skipped"), failed: count("failed"), transfersChecked: checked, results,
  };
  console.info("Payday check finished", { received: summary.received, awaited: summary.awaited, transfersChecked: checked });
  return summary;
}

/** Read-only for salary: it never posts a deposit or starts a split. Overlapping calls share one run. */
export function runPaydayAutomation(now = new Date()) {
  activeRun ??= runPaydayCheckNow(now).finally(() => { activeRun = null; });
  return activeRun;
}
