import type { ProfileOverview } from "@paysplit/contracts/profile";

export type OnboardingState =
  | { status: "loading" }
  | { status: "ready"; overview: ProfileOverview }
  | { status: "error"; message: string };

export type SandboxCheckState =
  | { status: "idle" | "running" | "success" }
  | { status: "error"; message: string };
