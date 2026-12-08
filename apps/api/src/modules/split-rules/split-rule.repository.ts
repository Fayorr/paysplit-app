import type { SplitDestination, SplitRule, SplitRuleSettings, SplitRuleStatusInput } from "@paysplit/contracts/split-rules";
import { createSupabaseServiceClient } from "../../lib/supabase-service-client.js";
import type { VerifiedSessionLocals } from "../../middleware/verified-session.js";

type RuleRow = {
  wallet_id: string | null;
  beneficiary_id: string | null;
  name: string;
  priority: SplitRule["priority"];
  allocation_method: SplitRule["allocation"]["method"];
  allocation_value: number;
  created_at: string;
  status: SplitRule["status"];
};

const columns = "wallet_id, beneficiary_id, name, priority, allocation_method, allocation_value, status, created_at";

function toRule(row: RuleRow): SplitRule {
  const settings: Omit<SplitRule, "walletId" | "beneficiaryId"> = {
    name: row.name,
    priority: row.priority,
    allocation: row.allocation_method === "fixed"
      ? { method: "fixed", amountMinor: row.allocation_value }
      : { method: "percentage", basisPoints: row.allocation_value },
    status: row.status,
    createdAt: row.created_at,
  };
  if (row.wallet_id) return { ...settings, walletId: row.wallet_id };
  if (row.beneficiary_id) return { ...settings, beneficiaryId: row.beneficiary_id };
  throw new Error("Split rule destination is missing.");
}

function destinationColumn(destination: SplitDestination) {
  return destination.kind === "wallet" ? "wallet_id" : "beneficiary_id";
}

function toColumns(settings: SplitRuleSettings) {
  const { allocation } = settings;
  return {
    name: settings.name,
    priority: settings.priority,
    allocation_method: allocation.method,
    allocation_value: allocation.method === "fixed" ? allocation.amountMinor : allocation.basisPoints,
  };
}

export function splitRuleRepository({ account, client }: VerifiedSessionLocals["session"]) {
  const ruleTable = () => client.from("split_rules");

  return {
    async list() {
      const result = await ruleTable().select(columns)
        .eq("user_id", account.id).order("priority").order("created_at").order("wallet_id").order("beneficiary_id");
      return { data: result.data?.map(toRule) ?? [], error: result.error };
    },

    async find(destination: SplitDestination) {
      const result = await ruleTable().select(columns)
        .eq("user_id", account.id).eq(destinationColumn(destination), destination.id).maybeSingle();
      return { data: result.data && toRule(result.data), error: result.error };
    },

    async create(destination: SplitDestination, settings: SplitRuleSettings) {
      const column = destinationColumn(destination);
      const result = await ruleTable()
        .upsert({ user_id: account.id, [column]: destination.id, ...toColumns(settings) }, {
          onConflict: column,
          ignoreDuplicates: true,
        })
        .select(columns).maybeSingle();
      return { data: result.data && toRule(result.data), error: result.error };
    },

    async update(destination: SplitDestination, settings: SplitRuleSettings) {
      const result = await ruleTable().update(toColumns(settings))
        .eq("user_id", account.id).eq(destinationColumn(destination), destination.id)
        .select(columns).maybeSingle();
      return { data: result.data && toRule(result.data), error: result.error };
    },
    async setStatus(destination: SplitDestination, status: SplitRuleStatusInput["status"]) {
      const from = status === "active" ? ["draft", "paused"] : ["active"];
      const result = await createSupabaseServiceClient().from("split_rules").update({ status })
        .eq("user_id", account.id).eq(destinationColumn(destination), destination.id).in("status", from)
        .select(columns).maybeSingle();
      return { data: result.data && toRule(result.data), error: result.error };
    },

    async remove(destination: SplitDestination) {
      const { error } = await ruleTable().delete()
        .eq("user_id", account.id).eq(destinationColumn(destination), destination.id);

      return { error };
    },
  };
}
