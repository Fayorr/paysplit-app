import type { AdminAccount, AdminOverview, AdminProfileInput, AdminUserDetails } from "@paysplit/contracts/admin";

import { apiRequest } from "./client";

export function getAdminSession(signal?: AbortSignal) {
  return apiRequest<AdminAccount>("admin/session", { signal });
}

export function getAdminOverview(signal?: AbortSignal) {
  return apiRequest<AdminOverview>("admin/overview", { signal });
}

export function getAdminUser(id: string, signal?: AbortSignal) {
  return apiRequest<AdminUserDetails>(`admin/users/${encodeURIComponent(id)}`, { signal });
}

export function saveAdminProfile(body: AdminProfileInput) {
  return apiRequest<AdminAccount>("admin/settings", { body, method: "PUT" });
}
