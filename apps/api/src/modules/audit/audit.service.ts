import { createSupabaseServiceClient } from "../../lib/supabase-service-client.js";

export type AuditEvent = {
  actorId: string | null;
  userId: string | null;
  action: string;
  targetId?: string | null;
  detail?: Record<string, unknown>;
};

/** Writes an append-only audit row. Auditing never blocks the money movement it describes. */
export async function recordAudit(event: AuditEvent) {
  try {
    const { error } = await createSupabaseServiceClient().from("audit_log").insert({
      actor_id: event.actorId, user_id: event.userId, action: event.action,
      target_id: event.targetId ?? null, detail: event.detail ?? {},
    });
    if (error) console.error("Audit log write failed", { action: event.action, code: error.code });
  } catch (error) {
    console.error("Audit log write failed", { action: event.action, error: String(error) });
  }
}

export async function readAuditLog(limit = 100, userId?: string) {
  const query = createSupabaseServiceClient().from("audit_log")
    .select("id, actor_id, user_id, action, target_id, detail, created_at")
    .order("created_at", { ascending: false }).limit(Math.min(Math.max(limit, 1), 500));
  if (userId) query.eq("user_id", userId);
  const { data, error } = await query;
  if (error) return [];
  return data.map((row) => ({
    id: Number(row.id), actorId: row.actor_id, userId: row.user_id, action: row.action, targetId: row.target_id,
    detail: row.detail as Record<string, unknown>, createdAt: row.created_at,
  }));
}
