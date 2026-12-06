import type { Metadata } from "next";

import { BeneficiariesWorkspace } from "@/features/beneficiaries/beneficiaries-workspace";

export const metadata: Metadata = { title: "Beneficiary Details | PaySplit" };

export default async function BeneficiaryPage({ params }: { params: Promise<{ beneficiaryId: string }> }) {
  const { beneficiaryId } = await params;
  return <BeneficiariesWorkspace key={beneficiaryId} id={beneficiaryId} />;
}
