import { z } from "zod";

export const salaryPreferencesInputSchema = z.strictObject({
  dayOfMonth: z.number().int().min(1).max(31),
});

export type SalaryPreferencesInput = z.infer<typeof salaryPreferencesInputSchema>;

export type ExpectedPayday = SalaryPreferencesInput & {
  nextDate: string;
  currentMonthPaydayReached: boolean;
};

export type SalaryPreferences = { expectedPayday: ExpectedPayday | null };
