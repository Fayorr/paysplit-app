import type { Metadata } from "next";

import { SplitRulesWorkspace } from "@/features/split-rules/split-rules-workspace";

export const metadata: Metadata = { title: "Beneficiary Split Rule | PaySplit" };

export default async function BeneficiarySplitRulePage({ params }: { params: Promise<{ beneficiaryId: string }> }) {
  const { beneficiaryId } = await params;
  return <SplitRulesWorkspace key={beneficiaryId} initialDestination={{ kind: "beneficiary", id: beneficiaryId }} />;
}
