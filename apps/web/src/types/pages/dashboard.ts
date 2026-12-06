import type { ProfileOverview } from "@paysplit/contracts/profile";
import type { SplitRulesOverview } from "@paysplit/contracts/split-rules";
import type { Wallet } from "@paysplit/contracts/wallets";

export type DashboardSession =
  | { state: "loading" }
  | { state: "ready"; overview: ProfileOverview }
  | { state: "error"; message: string };

export type DashboardOverview =
  | { state: "loading" }
  | { state: "ready"; wallets: Wallet[]; splits: SplitRulesOverview }
  | { state: "error" };
