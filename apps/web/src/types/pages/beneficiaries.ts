import type { Bank, Beneficiary } from "@paysplit/contracts/beneficiaries";
import type { BeneficiarySplitRule } from "@paysplit/contracts/split-rules";

export type BeneficiariesPageState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; beneficiaries: Beneficiary[]; rule: BeneficiarySplitRule | null };

export type BankListState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; banks: Bank[] };

export type BeneficiaryDialogState =
  | { mode: "new" }
  | { mode: "edit" | "remove"; beneficiary: Beneficiary };
