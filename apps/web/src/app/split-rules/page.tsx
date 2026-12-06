import type { Metadata } from "next";

import { SplitRulesWorkspace } from "@/features/split-rules/split-rules-workspace";

export const metadata: Metadata = { title: "Split Rules | PaySplit" };

export default function SplitRulesPage() {
  return <SplitRulesWorkspace />;
}
