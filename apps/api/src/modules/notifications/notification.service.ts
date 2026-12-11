import type { NotificationPreferences } from "@paysplit/contracts/monnify-sandbox";

import { simulatedPrefix } from "../../integrations/payouts/simulated.js";
import { createSupabaseServiceClient } from "../../lib/supabase-service-client.js";
import { formatMinor } from "../statements/money.js";

type Kind = "salary_received" | "disbursement_receipt" | "transfer_failed" | "split_summary" | "monthly_summary";

const defaults: NotificationPreferences = { salaryReceived: true, disbursementReceipts: true, monthlySummary: true };
// Mandatory notices cannot be switched off (FR-24): a failed transfer needs the customer's action.
const optional: Partial<Record<Kind, keyof NotificationPreferences>> = {
  salary_received: "salaryReceived", disbursement_receipt: "disbursementReceipts",
  split_summary: "monthlySummary", monthly_summary: "monthlySummary",
};

export async function readNotificationPreferences(userId: string): Promise<NotificationPreferences> {
  const { data } = await createSupabaseServiceClient().from("notification_preferences")
    .select("salary_received, disbursement_receipts, monthly_summary").eq("user_id", userId).maybeSingle();
  return data
    ? { salaryReceived: data.salary_received, disbursementReceipts: data.disbursement_receipts, monthlySummary: data.monthly_summary }
    : defaults;
}

export async function saveNotificationPreferences(userId: string, input: NotificationPreferences) {
  const { error } = await createSupabaseServiceClient().from("notification_preferences").upsert({
    user_id: userId, salary_received: input.salaryReceived, disbursement_receipts: input.disbursementReceipts,
    monthly_summary: input.monthlySummary, updated_at: new Date().toISOString(),
  }, { onConflict: "user_id" });
  if (error) throw new Error("Could not save notification preferences.");
  return input;
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);
}

function layout(title: string, lines: string[]) {
  return `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#101828;background:#f6f7f9;padding:24px">
<div style="max-width:520px;margin:auto;background:#fff;border-radius:12px;padding:24px">
<h1 style="font-size:20px;margin:0 0 16px">${escapeHtml(title)}</h1>
${lines.map((line) => `<p style="font-size:14px;line-height:1.5;margin:0 0 10px">${escapeHtml(line)}</p>`).join("")}
<p style="font-size:12px;color:#667085;margin-top:24px">PaySplit sandbox. Test activity only: no real money moved.</p>
</div></body></html>`;
}

/** Sends through Resend when configured, or the local Mailpit inbox during development. */
async function deliver(to: string, subject: string, html: string): Promise<{ status: "sent" | "skipped" | "failed"; detail: string | null }> {
  const from = process.env.EMAIL_FROM?.trim() || "PaySplit <onboarding@resend.dev>";
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const mailpit = process.env.EMAIL_DEV_MAILPIT_URL?.trim();
  try {
    if (resendKey) {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST", signal: AbortSignal.timeout(8000),
        headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: [to], subject, html }),
      });
      return response.ok ? { status: "sent", detail: null } : { status: "failed", detail: `Resend answered ${response.status}` };
    }
    if (mailpit) {
      const response = await fetch(new URL("/api/v1/send", mailpit), {
        method: "POST", signal: AbortSignal.timeout(5000), headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ From: { Email: "notifications@paysplit.test", Name: "PaySplit" }, To: [{ Email: to }], Subject: subject, HTML: html }),
      });
      return response.ok ? { status: "sent", detail: "mailpit" } : { status: "failed", detail: `Mailpit answered ${response.status}` };
    }
    return { status: "skipped", detail: "No email provider is configured." };
  } catch (error) {
    return { status: "failed", detail: String(error).slice(0, 200) };
  }
}

/** Queues and sends one email per event. The dedupe key makes repeated events a no-op. */
export async function notify(userId: string, kind: Kind, dedupeKey: string, subject: string, lines: string[]) {
  try {
    const client = createSupabaseServiceClient();
    const preference = optional[kind];
    if (preference && !(await readNotificationPreferences(userId))[preference]) return;

    const { data: user } = await client.auth.admin.getUserById(userId);
    const recipient = user.user?.email;
    if (!recipient) return;

    const { data: row, error } = await client.from("notification_outbox")
      .insert({ user_id: userId, kind, dedupe_key: dedupeKey, recipient, subject }).select("id").single();
    if (error) return; // Unique dedupe key: this event was already notified.

    const result = await deliver(recipient, subject, layout(subject, lines));
    await client.from("notification_outbox").update({
      status: result.status, detail: result.detail, sent_at: result.status === "sent" ? new Date().toISOString() : null,
    }).eq("id", row.id);
  } catch (error) {
    console.error("Notification failed", { kind, error: String(error) });
  }
}

export function notifySalaryReceived(userId: string, depositId: string, amountMinor: number, source: string) {
  return notify(userId, "salary_received", `salary:${depositId}`, "Your salary has arrived", [
    `We confirmed a salary payment of ${formatMinor(amountMinor)} into your PaySplit salary account.`,
    `Reference: ${depositId}`,
    source === "admin_test" ? "This was a sandbox test pay-in." : "Your active split rules run automatically.",
  ]);
}

export function notifySplitSummary(userId: string, depositId: string, result: { allocatedMinor: number; remainingMinor: number; allocations: { destinationName: string; allocatedMinor: number; outcome: string }[] }) {
  return notify(userId, "split_summary", `split:${depositId}`, "Your salary split summary", [
    `Allocated ${formatMinor(result.allocatedMinor)}. ${formatMinor(result.remainingMinor)} stays in your salary account.`,
    ...result.allocations.map((item) => `${item.destinationName}: ${item.outcome === "planned" ? formatMinor(item.allocatedMinor) : `skipped (${item.outcome.replaceAll("_", " ")})`}`),
  ]);
}

export async function notifyTransferOutcome(userId: string, transferId: string, outcome: "successful" | "failed") {
  const { data } = await createSupabaseServiceClient().from("beneficiary_transfers")
    .select("beneficiary_name, bank_name, account_number, amount_minor, provider_reference").eq("id", transferId).maybeSingle();
  if (!data) return;
  const destination = `${data.beneficiary_name}, ${data.bank_name} ••••${String(data.account_number).slice(-4)}`;
  if (outcome === "successful") {
    return notify(userId, "disbursement_receipt", `receipt:${transferId}`, "Transfer receipt", [
      `${formatMinor(Number(data.amount_minor))} was paid to ${destination}.`,
      `Reference: ${data.provider_reference ?? transferId}`,
      ...(data.provider_reference?.startsWith(simulatedPrefix) ? ["This was a simulated payout for the demo: no real money moved."] : []),
      "Download the receipt from Transactions in PaySplit.",
    ]);
  }
  return notify(userId, "transfer_failed", `failed:${transferId}:${data.provider_reference}`, "A transfer needs your attention", [
    `The ${formatMinor(Number(data.amount_minor))} transfer to ${destination} failed.`,
    "The money is held for this transfer. Retry it or return it to your salary account from Transactions.",
  ]);
}
