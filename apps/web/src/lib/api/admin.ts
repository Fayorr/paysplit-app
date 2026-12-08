import type { AdminAccount, AdminOverview, AdminProfileInput, AdminUserDetails } from "@paysplit/contracts/admin";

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

export function saveAdminProfile(body: AdminProfileInput) {
  return apiRequest<AdminAccount>("admin/settings", { body, method: "PUT" });
}
