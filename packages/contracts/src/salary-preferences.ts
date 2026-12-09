import { z } from "zod";

export const salaryPreferencesInputSchema = z.strictObject({
  dayOfMonth: z.number().int().min(1).max(31),
});

export type SalaryPreferencesInput = z.infer<typeof salaryPreferencesInputSchema>;

export type ExpectedPayday = SalaryPreferencesInput & {
  nextDate: string;
  currentMonthPaydayReached: boolean;
  /** True once a confirmed salary payment arrived this month (Lagos). The expected date alone never counts. */
  currentMonthSalaryReceived?: boolean;
};

export type SalaryPreferences = { expectedPayday: ExpectedPayday | null };

export const salaryIncomeSchema = z.strictObject({
  employer: z.string().trim().min(1).max(160, "Enter an employer name up to 160 characters.").nullable(),
  monthlySalaryMinor: z.int().positive("Enter a monthly salary above ₦0.").nullable(),
});

export type SalaryIncome = z.infer<typeof salaryIncomeSchema>;
