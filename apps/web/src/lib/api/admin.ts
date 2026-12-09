import type {
  AdminAccount, AdminOverview, AdminPayIn, AdminPayInResult, AdminProfileInput, AdminUserDetails, AuditEntry, PaydayRunSummary,
} from "@paysplit/contracts/admin";
import type { SandboxDepositInput, SandboxLedger } from "@paysplit/contracts/monnify-sandbox";

import { ApiRequestError, apiRequest } from "./client";

export async function getAdminSession(signal?: AbortSignal) {
  const account = await apiRequest<AdminAccount>("admin/session", { signal });
  if (!account?.id) throw new ApiRequestError("Could not check the admin session.", 503);
  return account;
}

export function getAdminOverview(signal?: AbortSignal) {
  return apiRequest<AdminOverview>("admin/overview", { signal });
}

export function getAdminUser(id: string, signal?: AbortSignal) {
  return apiRequest<AdminUserDetails>(`admin/users/${encodeURIComponent(id)}`, { signal });
}

export function runPaydayAutomation() {
  return apiRequest<PaydayRunSummary>("admin/payday-runs", { method: "POST" });
}

export function saveAdminProfile(body: AdminProfileInput) {
  return apiRequest<AdminAccount>("admin/settings", { body, method: "PUT" });
}

function fundingPath(userId: string) {
  return `admin/users/${encodeURIComponent(userId)}/sandbox`;
}

export function getAdminFundingLedger(userId: string, signal?: AbortSignal) {
  return apiRequest<SandboxLedger | null>(fundingPath(userId), { signal });
}

export function setupAdminSandboxAccount(userId: string) {
  return apiRequest<SandboxLedger>(`${fundingPath(userId)}/account`, { method: "POST" });
}

export function fundAdminSandboxAccount(userId: string, body: SandboxDepositInput) {
  return apiRequest<AdminPayInResult>(`${fundingPath(userId)}/deposits`, { body });
}

export function listAdminPayIns(signal?: AbortSignal) {
  return apiRequest<AdminPayIn[]>("admin/pay-ins", { signal });
}

export function readAdminAuditLog(signal?: AbortSignal) {
  return apiRequest<AuditEntry[]>("admin/audit", { signal });
}
