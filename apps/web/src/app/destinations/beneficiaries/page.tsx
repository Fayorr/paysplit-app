import type { Metadata } from "next";

import { BeneficiariesWorkspace } from "@/features/beneficiaries/beneficiaries-workspace";

export const metadata: Metadata = { title: "Beneficiaries | PaySplit" };

export default function BeneficiariesPage() {
  return <BeneficiariesWorkspace />;
}
