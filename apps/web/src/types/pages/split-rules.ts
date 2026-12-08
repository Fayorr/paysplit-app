import type { SplitRule, SplitRulesOverview } from "@paysplit/contracts/split-rules";

export type SplitRuleReview = SplitRule & { destinationName: string; destinationCategory?: string };

export type MonthlySalaryState =
  | { status: "loading" | "error" }
  | { status: "ready"; amountMinor: number | null };

export type SplitRulesPageState =
  | { status: "loading" }
  | { status: "ready"; overview: SplitRulesOverview }
  | { status: "error"; message: string };
