import type { SplitRulesOverview } from "@paysplit/contracts/split-rules";

export type SplitRulesPageState =
  | { status: "loading" }
  | { status: "ready"; overview: SplitRulesOverview }
  | { status: "error"; message: string };
