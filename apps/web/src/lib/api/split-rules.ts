import type {
  BeneficiaryRuleContext,
  SplitDestination,
  SplitPreview,
  SplitRule,
  SplitRuleSettings,
  SplitRuleStatusInput,
  SplitRulesOverview,
  WalletRuleContext,
} from "@paysplit/contracts/split-rules";

import { apiRequest } from "./client";

export function getSplitRules(signal?: AbortSignal) {
  return apiRequest<SplitRulesOverview>("split-rules", { signal });
}

export function previewSplit(amountMinor: number) {
  return apiRequest<SplitPreview>("split-rules/preview", { body: { amountMinor } });
}

function rulePath(destination: SplitDestination) {
  const collection = destination.kind === "wallet" ? "wallets" : "beneficiaries";
  return `split-rules/${collection}/${encodeURIComponent(destination.id)}`;
}

export function getWalletRule(walletId: string, signal?: AbortSignal) {
  return apiRequest<WalletRuleContext>(rulePath({ kind: "wallet", id: walletId }), { signal });
}

export function getBeneficiaryRule(beneficiaryId: string, signal?: AbortSignal) {
  return apiRequest<BeneficiaryRuleContext>(rulePath({ kind: "beneficiary", id: beneficiaryId }), { signal });
}

export function saveSplitRule(destination: SplitDestination, settings: SplitRuleSettings, editing: boolean) {
  return apiRequest<SplitRule>(rulePath(destination), {
    body: settings,
    method: editing ? "PUT" : "POST",
  });
}

export function removeSplitRule(destination: SplitDestination) {
  return apiRequest<void>(rulePath(destination), { method: "DELETE" });
}

export function updateSplitRuleStatus(destination: SplitDestination, status: SplitRuleStatusInput["status"]) {
  return apiRequest<SplitRule>(`${rulePath(destination)}/status`, { body: { status }, method: "PUT" });
}
