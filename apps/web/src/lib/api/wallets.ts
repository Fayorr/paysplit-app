import type { CreateWalletInput, Wallet, WalletSettings } from "@paysplit/contracts/wallets";

import { apiRequest } from "./client";

export function getWallets(signal?: AbortSignal) {
  return apiRequest<Wallet[]>("wallets", { signal });
}

export function getWallet(id: string, signal?: AbortSignal) {
  return apiRequest<Wallet>(`wallets/${encodeURIComponent(id)}`, { signal });
}

export function createWallet(input: CreateWalletInput) {
  return apiRequest<Wallet>("wallets", { body: input });
}

export function updateWallet(id: string, input: WalletSettings) {
  return apiRequest<Wallet>(`wallets/${encodeURIComponent(id)}`, { body: input, method: "PUT" });
}
