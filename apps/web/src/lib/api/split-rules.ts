import type {
  SplitRulesOverview,
  WalletRuleContext,
  WalletSplitRule,
  WalletSplitSettings,
} from "@paysplit/contracts/split-rules";

import { apiRequest } from "./client";

export function getSplitRules(signal?: AbortSignal) {
  return apiRequest<SplitRulesOverview>("split-rules", { signal });
}

function walletRulePath(walletId: string) {
  return `split-rules/wallets/${encodeURIComponent(walletId)}`;
}

export function getWalletRule(walletId: string, signal?: AbortSignal) {
  return apiRequest<WalletRuleContext>(walletRulePath(walletId), { signal });
}

export function saveWalletRule(walletId: string, settings: WalletSplitSettings, editing: boolean) {
  return apiRequest<WalletSplitRule>(walletRulePath(walletId), {
    body: settings,
    method: editing ? "PUT" : "POST",
  });
}
