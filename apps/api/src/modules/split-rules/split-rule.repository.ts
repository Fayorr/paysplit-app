import type { WalletSplitRule, WalletSplitSettings } from "@paysplit/contracts/split-rules";
import type { VerifiedSessionLocals } from "../../middleware/verified-session.js";

type RuleRow = {
  wallet_id: string;
  name: string;
  priority: WalletSplitRule["priority"];
  allocation_method: WalletSplitRule["allocation"]["method"];
  allocation_value: number;
  created_at: string;
  status: WalletSplitRule["status"];
};

const columns = "wallet_id, name, priority, allocation_method, allocation_value, status, created_at";

function toRule(row: RuleRow): WalletSplitRule {
  return {
    walletId: row.wallet_id,
    name: row.name,
    priority: row.priority,
    allocation: row.allocation_method === "fixed"
      ? { method: "fixed", amountMinor: row.allocation_value }
      : { method: "percentage", basisPoints: row.allocation_value },
    status: row.status,
    createdAt: row.created_at,
  };
}

function toColumns(settings: WalletSplitSettings) {
  const { allocation } = settings;
  return {
    name: settings.name,
    priority: settings.priority,
    allocation_method: allocation.method,
    allocation_value: allocation.method === "fixed" ? allocation.amountMinor : allocation.basisPoints,
  };
}

export function splitRuleRepository({ account, client }: VerifiedSessionLocals["session"]) {
  return {
    async list() {
      const result = await client.from("wallet_split_rules").select(columns)
        .eq("user_id", account.id).order("priority").order("created_at").order("wallet_id");
      return { data: result.data?.map(toRule) ?? [], error: result.error };
    },

    async find(walletId: string) {
      const result = await client.from("wallet_split_rules").select(columns)
        .eq("user_id", account.id).eq("wallet_id", walletId).maybeSingle();
      return { data: result.data && toRule(result.data), error: result.error };
    },

    async create(walletId: string, settings: WalletSplitSettings) {
      const result = await client.from("wallet_split_rules")
        .upsert({ user_id: account.id, wallet_id: walletId, ...toColumns(settings) }, {
          onConflict: "wallet_id",
          ignoreDuplicates: true,
        })
        .select(columns).maybeSingle();
      return { data: result.data && toRule(result.data), error: result.error };
    },

    async update(walletId: string, settings: WalletSplitSettings) {
      const result = await client.from("wallet_split_rules").update(toColumns(settings))
        .eq("user_id", account.id).eq("wallet_id", walletId).eq("status", "draft")
        .select(columns).maybeSingle();
      return { data: result.data && toRule(result.data), error: result.error };
    },
  };
}
