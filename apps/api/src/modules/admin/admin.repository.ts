import type { Account } from "@paysplit/contracts/auth";
import type { SandboxAccount } from "@paysplit/contracts/monnify-sandbox";
import type { User } from "@supabase/supabase-js";

import { createSupabaseServiceClient } from "../../lib/supabase-service-client.js";
import { ApiError } from "../../middleware/api-errors.js";

export type AdminDataClient = ReturnType<typeof createSupabaseServiceClient>;

export function userAccount(user: User): Account {
  const { first_name, last_name } = user.user_metadata;
  return {
    id: user.id,
    email: user.email ?? "",
    firstName: typeof first_name === "string" ? first_name : "",
    lastName: typeof last_name === "string" ? last_name : "",
  };
}

export async function findAuthUser(client: AdminDataClient, id: string) {
  const { data, error } = await client.auth.admin.getUserById(id);
  if (error?.status === 404) throw new ApiError(404, "User not found.");
  if (error || !data.user) throw new ApiError(503, "Could not load this user.");
  return data.user;
}

export async function listAuthUsers(client: AdminDataClient) {
  const users: User[] = [];
  const perPage = 100;
  for (let page = 1;; page += 1) {
    const result = await client.auth.admin.listUsers({ page, perPage });
    if (result.error) throw new ApiError(503, "Could not load the registered users.");
    users.push(...result.data.users);
    if (result.data.users.length < perPage) return users;
  }
}

export async function listSalaryAccounts(client: AdminDataClient) {
  const accounts = new Map<string, SandboxAccount>();
  const size = 250;
  for (let offset = 0;; offset += size) {
    const result = await client.from("monnify_sandbox_accounts")
      .select("user_id, account_reference, account_last_four, bank_name").order("user_id").range(offset, offset + size - 1);
    if (result.error) throw new ApiError(503, "Could not load the salary accounts.");
    for (const row of result.data) accounts.set(row.user_id, {
      reference: row.account_reference, bankName: row.bank_name, accountLastFour: row.account_last_four,
    });
    if (result.data.length < size) return accounts;
  }
}

export async function readSalaryReceipts(client: AdminDataClient, accountReference?: string) {
  const receipts = [];
  const size = 250;
  for (let offset = 0;; offset += size) {
    const query = client.from("monnify_sandbox_collections")
      .select("transaction_reference, account_reference, amount_paid_minor, verified_at").eq("kind", "reserved_account");
    if (accountReference) query.eq("account_reference", accountReference);
    const result = await query.order("verified_at", { ascending: false }).order("transaction_reference")
      .range(offset, offset + size - 1);
    if (result.error) throw new ApiError(503, "Could not load the verified salary receipts.");
    receipts.push(...result.data);
    if (result.data.length < size) return receipts;
  }
}

export async function readSimulatedDeposits(client: AdminDataClient, userId?: string) {
  const deposits = [];
  const size = 250;
  for (let offset = 0;; offset += size) {
    const query = client.from("monnify_sandbox_ledger")
      .select("id, user_id, amount_minor, created_at").eq("kind", "simulated_deposit").eq("source", "admin_test");
    if (userId) query.eq("user_id", userId);
    const result = await query.order("created_at", { ascending: false }).order("id")
      .range(offset, offset + size - 1);
    if (result.error) throw new ApiError(503, "Could not load the simulated salary deposits.");
    deposits.push(...result.data);
    if (result.data.length < size) return deposits;
  }
}
