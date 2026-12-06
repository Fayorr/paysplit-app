import type { ProfileOverview } from "@paysplit/contracts/profile";

export type AccountWorkspaceState =
  | { status: "loading" }
  | { status: "ready"; profile: ProfileOverview }
  | { status: "error" };
