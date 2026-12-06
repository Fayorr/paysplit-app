import type { WalletSplitRule, WalletSplitSettings } from "@paysplit/contracts/split-rules";

import { ApiError } from "../../middleware/api-errors.js";
import type { VerifiedSessionLocals } from "../../middleware/verified-session.js";
import { walletRepository } from "../wallets/wallet.repository.js";
import { getWallet, listWallets } from "../wallets/wallet.service.js";
import { splitRuleRepository } from "./split-rule.repository.js";

type Session = VerifiedSessionLocals["session"];

export async function overview(session: Session) {
  const [rules, wallets] = await Promise.all([
    splitRuleRepository(session).list(),
    listWallets(walletRepository(session)),
  ]);

  if (rules.error) throw new ApiError(503, "Could not load your split rules. Try again shortly.");

  return {
    rules: rules.data,
    wallets: wallets.map(({ id, name, category }) => ({ id, name, category })),
  };
}

export async function walletRule(session: Session, id: unknown) {
  const wallet = await getWallet(walletRepository(session), id);
  const { data, error } = await splitRuleRepository(session).find(wallet.id);
  if (error) throw new ApiError(503, "Could not load this draft. Try again shortly.");
  return { wallet, rule: data };
}

function matches(saved: WalletSplitRule, input: WalletSplitSettings) {
  if (saved.name !== input.name || saved.priority !== input.priority) return false;

  const { allocation } = input;
  if (allocation.method === "fixed") {
    return saved.allocation.method === "fixed" && saved.allocation.amountMinor === allocation.amountMinor;
  }
  return saved.allocation.method === "percentage" && saved.allocation.basisPoints === allocation.basisPoints;
}

export async function createDraft(session: Session, id: unknown, settings: WalletSplitSettings) {
  const wallet = await getWallet(walletRepository(session), id);
  const repository = splitRuleRepository(session);
  const created = await repository.create(wallet.id, settings);

  if (created.error) throw new ApiError(503, "Could not create this draft. Try again shortly.");
  if (created.data) return { rule: created.data, created: true };

  const existing = await repository.find(wallet.id);
  if (existing.error) throw new ApiError(503, "Could not confirm this draft. Try again shortly.");
  if (existing.data && matches(existing.data, settings)) {
    return { rule: existing.data, created: false };
  }
  throw new ApiError(409, "This Wallet already has a split rule. Reopen it to edit the saved draft.");
}

export async function updateDraft(session: Session, id: unknown, settings: WalletSplitSettings) {
  const wallet = await getWallet(walletRepository(session), id);
  const { data, error } = await splitRuleRepository(session).update(wallet.id, settings);
  if (error) throw new ApiError(503, "Could not save this draft. Try again shortly.");
  if (!data) throw new ApiError(404, "Split rule draft not found.");
  return data;
}
