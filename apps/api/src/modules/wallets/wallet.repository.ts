import type { Wallet, WalletSettings } from "@paysplit/contracts/wallets";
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

function toWallet(row: WalletRow): Wallet {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    accent: row.accent,
    description: row.description,
    targetAmountMinor: row.target_amount_minor,
    createdAt: row.created_at,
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

export function walletRepository({ client, account }: VerifiedSessionLocals["session"]) {
  return {
    async list() {
      const { data, error } = await client.from("wallets").select(walletColumns)
        .eq("user_id", account.id)
        .order("created_at", { ascending: false })
        .order("id");

      return { data: data?.map(toWallet) ?? [], error };
    },

    async find(id: string) {
      const { data, error } = await client.from("wallets").select(walletColumns)
        .eq("user_id", account.id)
        .eq("id", id)
        .maybeSingle();

      return { data: data && toWallet(data), error };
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
