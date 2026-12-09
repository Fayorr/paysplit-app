import type {
  BeneficiaryTransfer, BeneficiaryTransferDetail, NotificationPreferences, SandboxDisbursementInput, SandboxHistoryPage, SandboxHistoryQuery, SandboxInsights, SandboxLedger, SandboxOverview,
  SandboxSplitConfirmation, SandboxSplitResult, SandboxSplitReview,
} from "@paysplit/contracts/monnify-sandbox";

import { apiRequest } from "./client";

export function getSandboxOverview(signal?: AbortSignal) {
  return apiRequest<SandboxOverview>("monnify-sandbox", { signal });
}

export function getSandboxActivity(query: SandboxHistoryQuery, signal?: AbortSignal) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value) params.set(key, value);
  }
  return apiRequest<SandboxHistoryPage>(`monnify-sandbox/activity?${params}`, { signal });
}

export function getSandboxInsights(signal?: AbortSignal) {
  return apiRequest<SandboxInsights>("monnify-sandbox/insights", { signal });
}

export function simulateSandboxDisbursement(body: SandboxDisbursementInput) {
  return apiRequest<SandboxLedger>("monnify-sandbox/disbursements", { body });
}

export function reviewSandboxSplit(signal?: AbortSignal) {
  return apiRequest<SandboxSplitReview>("monnify-sandbox/splits/review", { signal });
}

export function confirmSandboxSplit(body: SandboxSplitConfirmation) {
  return apiRequest<SandboxSplitResult>("monnify-sandbox/splits", { body });
}

export function listBeneficiaryTransfers(signal?: AbortSignal) {
  return apiRequest<BeneficiaryTransfer[]>("monnify-sandbox/transfers", { signal });
}

export function getBeneficiaryTransfer(id: string, signal?: AbortSignal) {
  return apiRequest<BeneficiaryTransferDetail>(`monnify-sandbox/transfers/${encodeURIComponent(id)}`, { signal });
}

export function retryBeneficiaryTransfer(id: string) {
  return apiRequest<BeneficiaryTransferDetail>(`monnify-sandbox/transfers/${encodeURIComponent(id)}/retry`, { method: "POST" });
}

export function returnBeneficiaryTransfer(id: string) {
  return apiRequest<BeneficiaryTransferDetail>(`monnify-sandbox/transfers/${encodeURIComponent(id)}/return`, { method: "POST" });
}

export function getNotificationPreferences(signal?: AbortSignal) {
  return apiRequest<NotificationPreferences>("monnify-sandbox/notifications", { signal });
}

export function saveNotificationPreferences(body: NotificationPreferences) {
  return apiRequest<NotificationPreferences>("monnify-sandbox/notifications", { body, method: "PUT" });
}

export function statementUrl(from: string, to: string, format: "csv" | "pdf") {
  return `/api/monnify-sandbox/statement?${new URLSearchParams({ from, to, format })}`;
}

export function receiptUrl(id: string) {
  return `/api/monnify-sandbox/receipts/${encodeURIComponent(id)}`;
}
