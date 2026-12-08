import type { Beneficiary } from "@paysplit/contracts/beneficiaries";
import type { SandboxLedger } from "@paysplit/contracts/monnify-sandbox";

export type SandboxPageState =
  | { status: "loading" | "unavailable" }
  | { status: "error"; message: string }
  | { status: "ready"; ledger: SandboxLedger | null; beneficiaries: Beneficiary[] };
