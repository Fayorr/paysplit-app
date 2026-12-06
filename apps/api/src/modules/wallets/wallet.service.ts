import { walletIdSchema, type CreateWalletInput, type WalletSettings } from "@paysplit/contracts/wallets";

import { ApiError } from "../../middleware/api-errors.js";
import type { walletRepository } from "./wallet.repository.js";

type WalletRepository = ReturnType<typeof walletRepository>;

function parseWalletId(id: unknown) {
  const result = walletIdSchema.safeParse(id);
  if (!result.success) throw new ApiError(404, "Wallet not found.");
  return result.data;
}

export async function listWallets(repository: WalletRepository) {
  const { data, error } = await repository.list();
  if (error) throw new ApiError(503, "Could not load your Wallets. Try again shortly.");
  return data;
}

export async function getWallet(repository: WalletRepository, id: unknown) {
  const { data, error } = await repository.find(parseWalletId(id));
  if (error) throw new ApiError(503, "Could not load your Wallet. Try again shortly.");
  if (!data) throw new ApiError(404, "Wallet not found.");
  return data;
}

export async function createWallet(repository: WalletRepository, input: CreateWalletInput) {
  const { id, ...settings } = input;
  const created = await repository.insert(id, settings);
  if (created.error) throw new ApiError(503, "Could not create your Wallet. Try again shortly.");
  if (created.data) return { wallet: created.data, created: true };

  const existing = await repository.find(id);
  if (existing.error) throw new ApiError(503, "Could not confirm your Wallet. Try again shortly.");

  const sameWallet = existing.data &&
    existing.data.name === settings.name &&
    existing.data.category === settings.category &&
    existing.data.accent === settings.accent &&
    existing.data.description === settings.description &&
    existing.data.targetAmountMinor === settings.targetAmountMinor;

  if (!sameWallet) {
    throw new ApiError(409, "A previous request used this Wallet ID. Close the form and check your Wallets.");
  }

  return { wallet: existing.data, created: false };
}

export async function updateWallet(repository: WalletRepository, id: unknown, input: WalletSettings) {
  const { data, error } = await repository.update(parseWalletId(id), input);
  if (error) throw new ApiError(503, "Could not save your Wallet. Try again shortly.");
  if (!data) throw new ApiError(404, "Wallet not found.");
  return data;
}
