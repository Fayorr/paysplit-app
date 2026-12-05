import type { Account } from "@paysplit/contracts/auth";

export type DashboardSession =
  | { state: "loading" }
  | { state: "ready"; account: Account }
  | { state: "error"; message: string };
