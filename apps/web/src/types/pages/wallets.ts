import type { WalletSplitRule } from "@paysplit/contracts/split-rules";
import type { Wallet } from "@paysplit/contracts/wallets";

export type WalletPageState =
  | { status: "loading" }
  | { status: "ready"; wallets: Wallet[]; rule: WalletSplitRule | null }
  | { status: "error"; message: string };
