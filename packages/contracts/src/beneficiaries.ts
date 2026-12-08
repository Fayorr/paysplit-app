import { z } from "zod";

export const beneficiaryCategories = ["Family", "Personal", "Rent", "Utilities", "Education", "Bills", "Other"] as const;

export const paystackSandboxAccount = {
  bank: { code: "001", name: "Paystack Test Bank" },
  accountNumber: "1000000001",
} as const;

const bankCodeSchema = z.string().regex(/^[0-9]{2,12}$/, "Select a supported bank.");
const accountNumberSchema = z.string().regex(/^[0-9]{10}$/, "Enter a 10-digit account number.");

export const bankLookupSchema = z.strictObject({
  bankCode: bankCodeSchema,
  accountNumber: accountNumberSchema,
});

const checkedBankAccountSchema = bankLookupSchema.extend({
  confirmation: z.string().min(1).max(2048),
});

const beneficiarySettingsSchema = z.strictObject({
  name: z.string().trim().min(1, "Enter a beneficiary name.").max(80),
  category: z.enum(beneficiaryCategories),
  narration: z.string().trim().max(100).optional().transform((value) => value || null),
});

export const createBeneficiarySchema = beneficiarySettingsSchema.extend({
  id: z.uuid(),
  bankAccount: checkedBankAccountSchema,
});

export const updateBeneficiarySchema = beneficiarySettingsSchema.extend({
  bankAccount: checkedBankAccountSchema.optional(),
});

export type Bank = { code: string; name: string };
export type BankLookup = z.infer<typeof bankLookupSchema>;
export type BankLookupResult = { bankName: string; accountName: string; confirmation: string };
export type CreateBeneficiary = z.input<typeof createBeneficiarySchema>;
export type UpdateBeneficiary = z.input<typeof updateBeneficiarySchema>;
export type Beneficiary = {
  id: string;
  name: string;
  category: typeof beneficiaryCategories[number];
  bankCode: string;
  bankName: string;
  accountLastFour: string;
  accountName: string;
  narration: string | null;
  createdAt: string;
};
