import type { Beneficiary } from "@paysplit/contracts/beneficiaries";

import { createSupabaseServiceClient } from "../../lib/supabase-service-client.js";
import { ApiError } from "../../middleware/api-errors.js";
import type { VerifiedSessionLocals } from "../../middleware/verified-session.js";

type ProfileFields = Pick<Beneficiary, "name" | "category" | "narration">;
type BankFields = {
  bank_code: string;
  bank_name: string;
  account_number: string;
  account_name: string;
};
type BeneficiaryRow = ProfileFields & Omit<BankFields, "account_number"> & {
  id: string;
  account_last_four: string;
  created_at: string;
};

const visibleColumns = "id, name, category, bank_code, bank_name, account_name, account_last_four, narration, created_at";

function fromRow(row: BeneficiaryRow): Beneficiary {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    bankCode: row.bank_code,
    bankName: row.bank_name,
    accountLastFour: row.account_last_four,
    accountName: row.account_name,
    narration: row.narration,
    createdAt: row.created_at,
  };
}

export function beneficiaryRepository({ client, account }: VerifiedSessionLocals["session"]) {
  const reader = () => client.from("beneficiaries");
  const writer = () => createSupabaseServiceClient().from("beneficiaries");

  return {
    async list() {
      const { data, error } = await reader().select(visibleColumns)
        .eq("user_id", account.id).is("archived_at", null)
        .order("created_at", { ascending: false }).order("id");
      if (error) throw new ApiError(503, "Could not load your Beneficiaries.");

      return data.map(fromRow);
    },
    async find(id: string) {
      const { data, error } = await reader().select(visibleColumns)
        .eq("id", id).eq("user_id", account.id).is("archived_at", null).maybeSingle();
      if (error) throw new ApiError(503, "Could not load this Beneficiary.");
      if (!data) throw new ApiError(404, "Beneficiary not found.");

      return fromRow(data);
    },
    async insert(id: string, settings: ProfileFields, bank: BankFields) {
      const table = writer();
      const { data, error } = await table.upsert({ id, user_id: account.id, ...settings, ...bank }, {
        onConflict: "id",
        ignoreDuplicates: true,
      }).select(visibleColumns).maybeSingle();
      if (error) throw new ApiError(503, "Could not save this Beneficiary.");
      if (data) return fromRow(data);

      const { data: existing, error: existingError } = await table.select(`${visibleColumns}, account_number`)
        .eq("id", id).eq("user_id", account.id).is("archived_at", null).maybeSingle();
      if (existingError) throw new ApiError(503, "Could not confirm this Beneficiary was saved.");
      if (!existing || existing.name !== settings.name || existing.category !== settings.category ||
          existing.narration !== settings.narration || existing.bank_code !== bank.bank_code ||
          existing.account_number !== bank.account_number) {
        throw new ApiError(409, "A Beneficiary with this reference already exists. Reload your list.");
      }

      return fromRow(existing);
    },
    async update(id: string, settings: ProfileFields, bank?: BankFields) {
      const { data, error } = await writer().update({ ...settings, ...bank })
        .eq("id", id).eq("user_id", account.id).is("archived_at", null).select(visibleColumns).maybeSingle();
      if (error) throw new ApiError(503, "Could not update this Beneficiary.");
      if (!data) throw new ApiError(404, "Beneficiary not found.");

      return fromRow(data);
    },
    async archive(id: string) {
      const { error } = await writer().update({ archived_at: new Date().toISOString() })
        .eq("id", id).eq("user_id", account.id).is("archived_at", null);
      if (error?.code === "23503") {
        throw new ApiError(409, "Remove this Beneficiary’s linked split rule first.", "BENEFICIARY_HAS_SPLIT_RULE");
      }
      if (error) throw new ApiError(503, "Could not remove this Beneficiary.");
    },
  };
}
