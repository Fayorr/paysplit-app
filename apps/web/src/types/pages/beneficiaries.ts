import type { Bank, Beneficiary } from "@paysplit/contracts/beneficiaries";

export type BeneficiariesPageState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; beneficiaries: Beneficiary[] };

export type BankListState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; banks: Bank[] };
