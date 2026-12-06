import type { ProfileOverview } from "@paysplit/contracts/profile";

export type DashboardSession =
  | { state: "loading" }
  | { state: "ready"; overview: ProfileOverview }
  | { state: "error"; message: string };
