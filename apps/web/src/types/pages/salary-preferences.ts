import type { ExpectedPayday } from "@paysplit/contracts/salary-preferences";

export type PaydayState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; payday: ExpectedPayday | null };

export type PaydayLocation = "dashboard" | "split-rules" | "setup" | "settings";
