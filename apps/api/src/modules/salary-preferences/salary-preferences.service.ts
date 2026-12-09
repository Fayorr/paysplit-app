import type { SalaryIncome, SalaryPreferencesInput } from "@paysplit/contracts/salary-preferences";

import { createSupabaseServiceClient } from "../../lib/supabase-service-client.js";
import { ApiError } from "../../middleware/api-errors.js";
import { lagosDate, paydayStatus } from "../payday-runs/payday-schedule.js";
import type { VerifiedSessionLocals } from "../../middleware/verified-session.js";
import { projectPayday } from "./payday-calendar.js";

type SessionClient = VerifiedSessionLocals["session"]["client"];
const incomeColumns = "employer, monthly_salary_minor";

export async function getExpectedPayday(client: SessionClient, userId: string) {
  const { data, error } = await client.from("salary_preferences").select("expected_payday")
    .eq("user_id", userId).maybeSingle();

  if (error) throw new ApiError(503, "Could not load your expected payday. Try again shortly.");

  if (!data?.expected_payday) return null;
  const now = new Date();
  const received = await salaryReceivedThisMonth(userId, now);
  // Same rule as the admin payday check: this month's date stays the next expected salary until a
  // confirmed payment arrives (shown as awaited once it passes); after that, next month's date.
  const { expectedOn, nextExpectedOn } = paydayStatus(data.expected_payday, now, received ? 1 : 0);
  return {
    ...projectPayday(data.expected_payday, now),
    nextDate: received ? nextExpectedOn! : expectedOn,
    currentMonthSalaryReceived: received,
  };
}

/** FR-08: only a confirmed salary payment (never the expected date) marks this month's salary as received. */
async function salaryReceivedThisMonth(userId: string, now: Date) {
  try {
    const { year, month } = lagosDate(now);
    const monthStart = new Date(Date.UTC(year, month - 1, 1, -1)).toISOString();
    const { count } = await createSupabaseServiceClient().from("monnify_sandbox_ledger")
      .select("id", { count: "exact", head: true }).eq("user_id", userId).eq("kind", "simulated_deposit").gte("created_at", monthStart);
    return (count ?? 0) > 0;
  } catch {
    return false;
  }
}

export async function saveExpectedPayday(client: SessionClient, userId: string, input: SalaryPreferencesInput) {
  const { data, error } = await client.from("salary_preferences")
    .upsert({ user_id: userId, expected_payday: input.dayOfMonth }, { onConflict: "user_id" })
    .select("expected_payday").single();

  if (error) throw new ApiError(503, "Could not save your expected payday. Try again shortly.");

  return projectPayday(data.expected_payday, new Date());
}

export async function getSalaryIncome(client: SessionClient, userId: string): Promise<SalaryIncome> {
  const { data, error } = await client.from("salary_preferences").select(incomeColumns)
    .eq("user_id", userId).maybeSingle();
  if (error) throw new ApiError(503, "Could not load your salary details.");
  return { employer: data?.employer ?? null, monthlySalaryMinor: data?.monthly_salary_minor ?? null };
}

export async function saveSalaryIncome(client: SessionClient, userId: string, income: SalaryIncome): Promise<SalaryIncome> {
  const { data, error } = await client.from("salary_preferences").upsert({
    user_id: userId, employer: income.employer, monthly_salary_minor: income.monthlySalaryMinor,
  }, { onConflict: "user_id" }).select(incomeColumns).single();

  if (error) throw new ApiError(503, "Could not save your salary details. Try again.");
  return { employer: data.employer, monthlySalaryMinor: data.monthly_salary_minor };
}
