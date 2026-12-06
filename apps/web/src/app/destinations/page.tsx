import type { Metadata } from "next";

import { WalletWorkspace } from "@/features/wallets/wallet-workspace";

export const metadata: Metadata = {
  title: "Destinations | PaySplit",
};

export default function DestinationsPage() {
  return <WalletWorkspace />;
}
