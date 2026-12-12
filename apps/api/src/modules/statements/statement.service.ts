import type { Account } from "@paysplit/contracts/auth";
import type { SandboxHistoryEntry, StatementQuery } from "@paysplit/contracts/monnify-sandbox";

import { simulatedPrefix } from "../../integrations/payouts/simulated.js";
import { renderPdf, type PdfLine } from "../../lib/pdf.js";
import { createSupabaseServiceClient } from "../../lib/supabase-service-client.js";
import { ApiError } from "../../middleware/api-errors.js";
import { lagosDayStart } from "../monnify-sandbox/sandbox-activity.service.js";
import { plainMinor } from "./money.js";

const kindLabel: Record<SandboxHistoryEntry["kind"], string> = {
  deposit: "Salary received", wallet: "Wallet allocation", beneficiary: "Beneficiary transfer", split: "Salary split",
};

export type Statement = {
  from: string;
  to: string;
  openingMinor: number;
  closingMinor: number;
  receivedMinor: number;
  walletMinor: number;
  /** Transfers the provider confirmed as paid. */
  beneficiaryMinor: number;
  /** Transfers still in progress, or failed and held until retried or returned. Not counted as sent. */
  heldMinor: number;
  /** Transfers in this period that failed and were later returned to the salary account. */
  reversedOutMinor: number;
  /** Credits to the salary account from returned transfers, posted in this period. */
  returnedMinor: number;
  entries: SandboxHistoryEntry[];
};

/** Opening + received + returned - wallets - sent - held - returned transfers = closing. */
export function statementReconciles(statement: Statement) {
  return statement.openingMinor + statement.receivedMinor + statement.returnedMinor - statement.walletMinor
    - statement.beneficiaryMinor - statement.heldMinor - statement.reversedOutMinor === statement.closingMinor;
}

async function salaryBalanceBefore(userId: string, before: string) {
  const client = createSupabaseServiceClient();
  let total = 0;
  const size = 1000;
  for (let offset = 0;; offset += size) {
    const { data, error } = await client.from("ledger_entries").select("debit_minor, credit_minor")
      .eq("user_id", userId).eq("account", "salary").lt("created_at", before).order("id").range(offset, offset + size - 1);
    if (error) throw new ApiError(503, "Could not load the ledger balance.");
    for (const row of data) total += Number(row.debit_minor) - Number(row.credit_minor);
    if (data.length < size) return total;
  }
}

async function reversalsBetween(userId: string, from: string, to: string) {
  const { data, error } = await createSupabaseServiceClient().from("ledger_entries").select("debit_minor")
    .eq("user_id", userId).eq("account", "salary").eq("transaction_kind", "transfer_reversal")
    .gte("created_at", from).lt("created_at", to);
  if (error) throw new ApiError(503, "Could not load the ledger reversals.");
  return data.reduce((total, row) => total + Number(row.debit_minor), 0);
}

/** Statement totals come from the same ledger as balances, so opening + movements = closing. */
export async function buildStatement(account: Account, query: StatementQuery): Promise<Statement> {
  const from = lagosDayStart(query.from);
  const to = lagosDayStart(query.to, 1);
  const client = createSupabaseServiceClient();
  const entries: SandboxHistoryEntry[] = [];
  let cursor: { at: string; kind: string; id: string } | null = null;
  for (let page = 0; page < 20; page += 1) {
    const { data, error } = await client.rpc("read_monnify_sandbox_activity", {
      p_user_id: account.id, p_from: from, p_to: to, p_limit: 500,
      p_before_at: cursor?.at, p_before_kind: cursor?.kind, p_before_id: cursor?.id,
    });
    if (error) throw new ApiError(503, "Could not load the statement.");
    const rows = data as SandboxHistoryEntry[];
    entries.push(...rows.filter((row) => row.kind !== "split"));
    if (rows.length < 500) break;
    const last = rows.at(-1)!;
    cursor = { at: last.createdAt, kind: last.kind, id: last.id };
  }

  const [openingMinor, closingMinor, returnedMinor] = await Promise.all([
    salaryBalanceBefore(account.id, from), salaryBalanceBefore(account.id, to), reversalsBetween(account.id, from, to),
  ]);
  const sum = (kind: SandboxHistoryEntry["kind"], statuses?: string[]) => entries
    .filter((entry) => entry.kind === kind && (!statuses || statuses.includes(entry.status ?? "successful")))
    .reduce((total, entry) => total + entry.amountMinor, 0);
  return {
    from: query.from, to: query.to, openingMinor, closingMinor, returnedMinor,
    receivedMinor: sum("deposit"), walletMinor: sum("wallet"),
    beneficiaryMinor: sum("beneficiary", ["successful"]),
    heldMinor: sum("beneficiary", ["pending", "processing", "retrying", "failed"]),
    reversedOutMinor: sum("beneficiary", ["reversed"]),
    entries: entries.reverse(),
  };
}

function csvCell(value: string) {
  // Quote every cell and neutralise spreadsheet formulas.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function statementCsv(statement: Statement) {
  const rows = [
    ["Date", "Reference", "Type", "Description", "Status", "Provider reference", "Money in (NGN)", "Money out (NGN)"],
    ...statement.entries.map((entry) => [
      entry.createdAt, entry.id, kindLabel[entry.kind], entry.destinationName, entry.status ?? "successful",
      entry.providerReference ?? "",
      entry.kind === "deposit" ? plainMinor(entry.amountMinor) : "",
      entry.kind === "deposit" ? "" : plainMinor(entry.amountMinor),
    ]),
    [],
    ["Opening salary balance", "", "", "", "", "", plainMinor(statement.openingMinor), ""],
    ["Salary received", "", "", "", "", "", plainMinor(statement.receivedMinor), ""],
    ["Returned from failed transfers", "", "", "", "", "", plainMinor(statement.returnedMinor), ""],
    ["Allocated to wallets", "", "", "", "", "", "", plainMinor(statement.walletMinor)],
    ["Sent to beneficiaries (confirmed)", "", "", "", "", "", "", plainMinor(statement.beneficiaryMinor)],
    ["Transfers pending or failed (held, not sent)", "", "", "", "", "", "", plainMinor(statement.heldMinor)],
    ["Transfers that failed and were returned", "", "", "", "", "", "", plainMinor(statement.reversedOutMinor)],
    ["Closing salary balance", "", "", "", "", "", plainMinor(statement.closingMinor), ""],
  ];
  return `﻿${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

const ngn = (minor: number) => `NGN ${plainMinor(minor).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;
const shortDate = (iso: string) => new Date(iso).toLocaleString("en-GB", { timeZone: "Africa/Lagos", dateStyle: "medium", timeStyle: "short" });

export function statementPdf(statement: Statement, account: Account) {
  const lines: PdfLine[] = [
    { text: "PaySplit account statement", size: 18, bold: true },
    { text: `${account.email}`, gap: 4 },
    { text: `Period: ${statement.from} to ${statement.to} (Africa/Lagos)` },
    { text: "Sandbox statement. Test activity only.", color: [0.4, 0.44, 0.52] },
    { text: "Summary", size: 13, bold: true, gap: 12 },
    { text: `Opening salary balance          ${ngn(statement.openingMinor)}` },
    { text: `Salary received                 ${ngn(statement.receivedMinor)}` },
    { text: `Returned from failed transfers  ${ngn(statement.returnedMinor)}` },
    { text: `Allocated to wallets            ${ngn(statement.walletMinor)}` },
    { text: `Sent to beneficiaries           ${ngn(statement.beneficiaryMinor)}` },
    { text: `Held: pending or failed         ${ngn(statement.heldMinor)}` },
    { text: `Failed transfers returned       ${ngn(statement.reversedOutMinor)}` },
    { text: `Closing salary balance          ${ngn(statement.closingMinor)}`, bold: true },
    { text: "Transactions", size: 13, bold: true, gap: 12 },
  ];
  if (statement.entries.length === 0) lines.push({ text: "No transactions in this period." });
  for (const entry of statement.entries) {
    const sign = entry.kind === "deposit" ? "+" : "-";
    lines.push({ text: `${shortDate(entry.createdAt)}   ${kindLabel[entry.kind]}   ${sign}${ngn(entry.amountMinor)}   ${entry.status ?? "successful"}`, bold: true, gap: 4 });
    lines.push({ text: `${entry.destinationName}  |  Ref ${entry.id}${entry.providerReference ? `  |  Provider ${entry.providerReference}` : ""}`, size: 8, color: [0.4, 0.44, 0.52] });
  }
  return renderPdf(lines, { title: `PaySplit statement ${statement.from} to ${statement.to}` });
}

/** A receipt for one completed movement, read from the authoritative ledger row. */
export async function receiptPdf(account: Account, id: string) {
  const client = createSupabaseServiceClient();
  const { data: movement, error } = await client.from("monnify_sandbox_ledger")
    .select("id, kind, amount_minor, beneficiary_name, wallet_name, created_at, source, provider_reference")
    .eq("user_id", account.id).eq("id", id).maybeSingle();
  if (error) throw new ApiError(503, "Could not load the receipt.");
  if (!movement) throw new ApiError(404, "That transaction was not found.");

  let status = "Successful";
  let destination = movement.wallet_name ?? movement.beneficiary_name ?? "Salary account";
  let providerReference = movement.provider_reference as string | null;
  if (movement.kind === "simulated_disbursement") {
    const { data: transfer } = await client.from("beneficiary_transfers")
      .select("status, bank_name, account_number, provider_reference, settled_at").eq("id", id).maybeSingle();
    if (transfer?.status !== "successful") {
      throw new ApiError(409, "A receipt is available once the transfer has succeeded.", "RECEIPT_NOT_READY");
    }
    destination = `${movement.beneficiary_name}, ${transfer.bank_name} ****${String(transfer.account_number).slice(-4)}`;
    providerReference = transfer.provider_reference;
    status = "Successful";
  }
  const type = movement.kind === "simulated_deposit" ? "Salary received"
    : movement.kind === "simulated_wallet_allocation" ? "Wallet allocation" : "Beneficiary transfer";
  const source = movement.kind === "simulated_deposit"
    ? (movement.source === "monnify" ? "Employer payment via Monnify" : "Sandbox test pay-in") : "PaySplit salary account";

  return renderPdf([
    { text: "PaySplit receipt", size: 18, bold: true },
    { text: "Sandbox receipt. Test activity only.", color: [0.4, 0.44, 0.52] },
    { text: `Amount: ${ngn(Number(movement.amount_minor))}`, size: 14, bold: true, gap: 14 },
    { text: `Status: ${status}`, gap: 6 },
    { text: `Type: ${type}` },
    { text: `Date: ${shortDate(movement.created_at)}` },
    { text: `From: ${source}` },
    { text: `To: ${destination}` },
    { text: `Transaction reference: ${movement.id}` },
    ...(providerReference ? [{ text: `Provider reference: ${providerReference}` }] : []),
    ...(providerReference?.startsWith(simulatedPrefix)
      ? [{ text: "Simulated payout: no real money moved to this beneficiary.", bold: true }] : []),
    { text: `Account holder: ${account.email}`, gap: 10 },
  ], { title: `PaySplit receipt ${movement.id}` });
}
