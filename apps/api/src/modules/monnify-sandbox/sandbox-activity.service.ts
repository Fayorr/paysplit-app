import type { Account } from "@paysplit/contracts/auth";
import type {
  SandboxHistoryEntry, SandboxHistoryPage, SandboxHistoryQuery, SandboxInsights,
} from "@paysplit/contracts/monnify-sandbox";

import { createSupabaseServiceClient } from "../../lib/supabase-service-client.js";
import { ApiError } from "../../middleware/api-errors.js";
import { isSandboxAdmin, isSandboxEnabled } from "../../middleware/sandbox-access.js";

const pageSize = 25;

/** Midnight in Lagos (UTC+1) for a calendar date, optionally some days later. */
export function lagosDayStart(date: string, addDays = 0) {
  const [year, month, day] = date.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month - 1, day + addDays, -1)).toISOString();
}

export async function getSandboxActivity(account: Account, query: SandboxHistoryQuery): Promise<SandboxHistoryPage> {
  if (!isSandboxEnabled()) return { entries: [], nextCursor: null };
  const { data, error } = await createSupabaseServiceClient().rpc("read_monnify_sandbox_activity", {
    p_user_id: account.id,
    p_kind: query.kind,
    p_wallet_id: query.walletId,
    p_query: query.query,
    p_before_at: query.beforeAt,
    p_before_kind: query.beforeKind,
    p_before_id: query.beforeId,
    p_limit: pageSize + 1,
    p_status: query.status,
    p_from: query.from ? lagosDayStart(query.from) : undefined,
    p_to: query.to ? lagosDayStart(query.to, 1) : undefined,
  });
  if (error) throw new ApiError(503, "Could not load the sandbox activity.");

  const rows: SandboxHistoryEntry[] = data;
  const entries = rows.slice(0, pageSize);
  const last = rows.length > pageSize ? entries.at(-1) : undefined;
  return {
    entries,
    nextCursor: last ? { beforeAt: last.createdAt, beforeKind: last.kind, beforeId: last.id } : null,
  };
}

export async function getSandboxInsights(account: Account): Promise<SandboxInsights> {
  if (!isSandboxEnabled()) return { isAdmin: false, summary: null };
  const { data, error } = await createSupabaseServiceClient().rpc("read_monnify_sandbox_insights", {
    p_user_id: account.id,
  });
  if (error) throw new ApiError(503, "Could not load the sandbox charts.");
  return { isAdmin: isSandboxAdmin(account), summary: data };
}
