import type { Metadata } from "next";

import { SplitRulesWorkspace } from "@/features/split-rules/split-rules-workspace";

export const metadata: Metadata = { title: "Wallet Split Rule | PaySplit" };

export default async function WalletSplitRulePage({ params }: { params: Promise<{ walletId: string }> }) {
  const { walletId } = await params;
  return <SplitRulesWorkspace key={walletId} initialDestination={{ kind: "wallet", id: walletId }} />;
}
