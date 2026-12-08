import type { Wallet, WalletSettings } from "@paysplit/contracts/wallets";

import { createSupabaseServiceClient } from "../../lib/supabase-service-client.js";
import { isSandboxEnabled } from "../../middleware/sandbox-access.js";
import type { VerifiedSessionLocals } from "../../middleware/verified-session.js";

type WalletRow = {
  id: string;
  name: string;
  category: Wallet["category"];
  accent: Wallet["accent"];
  description: string | null;
  target_amount_minor: number | null;
  created_at: string;
};

const walletColumns = "id, name, category, accent, description, target_amount_minor, created_at";

function toWallet(row: WalletRow, balances?: ReadonlyMap<string, number>): Wallet {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    accent: row.accent,
    description: row.description,
    targetAmountMinor: row.target_amount_minor,
    createdAt: row.created_at,
    sandboxBalanceMinor: balances?.get(row.id),
  };
}

function settingsColumns(settings: WalletSettings) {
  return {
    name: settings.name,
    category: settings.category,
    accent: settings.accent,
    description: settings.description,
    target_amount_minor: settings.targetAmountMinor,
  };
}

async function sandboxBalances(userId: string) {
  if (!isSandboxEnabled()) return { balances: undefined, error: null };
  const { data, error } = await createSupabaseServiceClient().rpc("monnify_sandbox_wallet_balances", {
    p_user_id: userId,
  });
  const rows: { wallet_id: string; balance_minor: number }[] = data ?? [];
  return { balances: new Map(rows.map(({ wallet_id, balance_minor }) => [wallet_id, balance_minor])), error };
}

export function walletRepository({ client, account }: VerifiedSessionLocals["session"]) {
  return {
    async list() {
      const [{ data, error }, sandbox] = await Promise.all([
        client.from("wallets").select(walletColumns).eq("user_id", account.id)
          .order("created_at", { ascending: false }).order("id"),
        sandboxBalances(account.id),
      ]);

      return { data: data?.map((row) => toWallet(row, sandbox.balances)) ?? [], error: error ?? sandbox.error };
    },

    async find(id: string) {
      const [{ data, error }, sandbox] = await Promise.all([
        client.from("wallets").select(walletColumns).eq("user_id", account.id).eq("id", id).maybeSingle(),
        sandboxBalances(account.id),
      ]);

      return { data: data && toWallet(data, sandbox.balances), error: error ?? sandbox.error };
    },

    async insert(id: string, settings: WalletSettings) {
      const { data, error } = await client.from("wallets")
        .upsert({ id, user_id: account.id, ...settingsColumns(settings) }, {
          onConflict: "id",
          ignoreDuplicates: true,
        })
        .select(walletColumns)
        .maybeSingle();

      return { data: data && toWallet(data), error };
    },

    async update(id: string, settings: WalletSettings) {
      const { data, error } = await client.from("wallets").update(settingsColumns(settings))
        .eq("user_id", account.id)
        .eq("id", id)
        .select(walletColumns)
        .maybeSingle();

      return { data: data && toWallet(data), error };
    },
  };
}
