import type { IdentityVerificationProgress } from "@paysplit/contracts/identity-verification";
import type { ProfileOverview } from "@paysplit/contracts/profile";

export type OnboardingState =
  | { status: "loading" }
  | { status: "ready"; overview: ProfileOverview }
  | { status: "error"; message: string };

export type SandboxCheckState =
  | { status: "idle" | "running" }
  | { status: "error"; message: string };

export type IdentityProgressState =
  | { status: "loading" | "error" }
  | { status: "ready"; progress: IdentityVerificationProgress };
