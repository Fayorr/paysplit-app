import type { Wallet } from "@paysplit/contracts/wallets";

export type WalletPageState =
  | { status: "loading" }
  | { status: "ready"; wallets: Wallet[] }
  | { status: "error"; message: string };
