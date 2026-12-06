import type { SalaryPreferencesInput } from "@paysplit/contracts/salary-preferences";

import { ApiError } from "../../middleware/api-errors.js";
import type { VerifiedSessionLocals } from "../../middleware/verified-session.js";
import { projectPayday } from "./payday-calendar.js";

type SessionClient = VerifiedSessionLocals["session"]["client"];

export async function getExpectedPayday(client: SessionClient, userId: string) {
  const { data, error } = await client.from("salary_preferences").select("expected_payday")
    .eq("user_id", userId).maybeSingle();

  if (error) throw new ApiError(503, "Could not load your expected payday. Try again shortly.");

  return data ? projectPayday(data.expected_payday, new Date()) : null;
}

export async function saveExpectedPayday(client: SessionClient, userId: string, input: SalaryPreferencesInput) {
  const { data, error } = await client.from("salary_preferences")
    .upsert({ user_id: userId, expected_payday: input.dayOfMonth }, { onConflict: "user_id" })
    .select("expected_payday").single();

  if (error) throw new ApiError(503, "Could not save your expected payday. Try again shortly.");

  return projectPayday(data.expected_payday, new Date());
}
