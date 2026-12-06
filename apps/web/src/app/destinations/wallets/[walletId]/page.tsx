import type { Metadata } from "next";

import { WalletWorkspace } from "@/features/wallets/wallet-workspace";

export const metadata: Metadata = {
  title: "Wallet Details | PaySplit",
};

export default async function WalletPage({ params }: { params: Promise<{ walletId: string }> }) {
  const { walletId } = await params;
  return <WalletWorkspace key={walletId} walletId={walletId} />;
}
