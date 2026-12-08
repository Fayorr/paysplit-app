import { z } from "zod";

export const walletCategories = [
  "Savings", "Emergency", "Rent", "Bills", "Education", "Travel", "Investment", "Other",
] as const;

export const walletAccents = ["Green", "Orange", "Purple", "Blue"] as const;
export const walletIdSchema = z.uuid({ error: "This Wallet could not be found." });

export const walletSettingsSchema = z.strictObject({
  name: z.string().trim().min(1, "Enter a name for your Wallet.").max(100, "Use 100 characters or fewer."),
  category: z.enum(walletCategories, { error: "Select a Wallet category." }),
  accent: z.enum(walletAccents, { error: "Select an accent colour." }).default("Green"),
  description: z.string().trim().max(500, "Use 500 characters or fewer for the description.")
    .nullish().transform((value) => value || null),
  targetAmountMinor: z.int("Enter a valid target amount.").positive("Enter a target above ₦0.")
    .nullable().default(null),
});

export const createWalletSchema = walletSettingsSchema.extend({ id: walletIdSchema });

export type WalletSettings = z.output<typeof walletSettingsSchema>;
export type CreateWalletInput = z.output<typeof createWalletSchema>;
export type Wallet = WalletSettings & { id: string; createdAt: string; sandboxBalanceMinor?: number };
