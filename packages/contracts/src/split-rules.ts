import { z } from "zod";

import type { Beneficiary } from "./beneficiaries.js";
import type { Wallet } from "./wallets.js";

export const splitPriorities = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

export const walletSplitSettingsSchema = z.strictObject({
  name: z.string().trim().min(1, "Enter a rule name.").max(100, "Use 100 characters or fewer."),
  priority: z.literal(splitPriorities, { error: "Select a priority between 1 and 10." }),
  allocation: z.discriminatedUnion("method", [
    z.strictObject({
      method: z.literal("fixed"),
      amountMinor: z.int("Enter a valid fixed amount.").positive("Enter a fixed amount above ₦0."),
    }),
    z.strictObject({
      method: z.literal("percentage"),
      basisPoints: z.int("Enter a percentage with up to two decimal places.")
        .min(1, "Enter a percentage above 0%.").max(10_000, "Enter a percentage up to 100%."),
    }),
  ]),
});

export type WalletSplitSettings = z.infer<typeof walletSplitSettingsSchema>;
export type SplitRuleSettings = WalletSplitSettings;
type DraftSplitRule = SplitRuleSettings & {
  status: "draft";
  createdAt: string;
};
export type WalletSplitRule = DraftSplitRule & { walletId: string };
export type BeneficiarySplitRule = DraftSplitRule & { beneficiaryId: string };
export type SplitRule = WalletSplitRule | BeneficiarySplitRule;
export type SplitDestination = { kind: "wallet" | "beneficiary"; id: string };

export function splitDestination(rule: SplitRule): SplitDestination {
  return "walletId" in rule ? { kind: "wallet", id: rule.walletId } : { kind: "beneficiary", id: rule.beneficiaryId };
}

export type WalletRuleContext = { wallet: Wallet; rule: WalletSplitRule | null };
export type BeneficiaryRuleContext = { beneficiary: Beneficiary; rule: BeneficiarySplitRule | null };
export type SplitRulesOverview = {
  rules: WalletSplitRule[];
  wallets: Pick<Wallet, "id" | "name" | "category">[];
  beneficiaryRules: BeneficiarySplitRule[];
  beneficiaries: Pick<Beneficiary, "id" | "name" | "category" | "accountLastFour">[];
};
