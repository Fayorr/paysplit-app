import type {
  SandboxDisbursementInput, SandboxHistoryPage, SandboxHistoryQuery, SandboxInsights, SandboxLedger, SandboxOverview,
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
