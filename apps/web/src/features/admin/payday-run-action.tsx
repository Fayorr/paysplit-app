"use client";

import type { PaydayRunReason, PaydayRunResult, PaydayRunSummary } from "@paysplit/contracts/admin";
import { useRef, useState } from "react";

import { FormDialog } from "@/components/forms/form-dialog";
import { runPaydayAutomation } from "@/lib/api/admin";
import { ApiRequestError } from "@/lib/api/client";
import { formatNaira } from "@/lib/money/naira";

import { useAdmin } from "./admin-shell";
import { AdminTable, Status } from "./admin-tables";
import styles from "./admin.module.css";

const reasons: Record<PaydayRunReason, string> = {
  no_sandbox_account: "No salary account yet",
  no_payday: "No expected payday saved",
  kyc_incomplete: "KYC not complete",
  error: "Could not check. Try again",
};

const statusLabel: Record<PaydayRunResult["status"], string> = {
  received: "Salary received", awaited: "Salary still awaited", not_due: "Not yet due", skipped: "Skipped", failed: "Failed",
};

const statusTone: Record<PaydayRunResult["status"], "good" | "pending" | "neutral"> = {
  received: "good", awaited: "pending", not_due: "neutral", skipped: "neutral", failed: "neutral",
};

function detail(result: PaydayRunResult) {
  if (result.reason) return reasons[result.reason];
  if (result.status === "received") return `${formatNaira(result.receivedMinor)} confirmed this month. Next expected ${result.nextExpectedOn}`;
  if (result.status === "awaited") return `Expected ${result.expectedOn}. No confirmed payment yet, so nothing was split`;
  return `Expected ${result.expectedOn}`;
}

export function PaydayRunAction() {
  const { refreshAdminData } = useAdmin();
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState<PaydayRunSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      setSummary(await runPaydayAutomation());
      refreshAdminData();
    } catch (caught) {
      setError(caught instanceof ApiRequestError ? caught.message : "Could not check paydays.");
    } finally {
      setBusy(false);
    }
  }

  // Customers who are simply not due yet are noise; keep everything that needs attention.
  const rows = summary?.results.filter((result) => result.status !== "not_due") ?? [];
  const notDue = summary?.notDue ?? 0;

  return <>
    <button type="button" className={styles.outline} disabled={busy} onClick={run}>
      {busy ? "Checking paydays…" : "Check paydays"}
    </button>
    {error && <p role="alert">{error}</p>}
    {summary && (
      <FormDialog dialog={dialog} title="Payday check" busy={false} onClose={() => setSummary(null)}
        description={`${summary.received} received · ${summary.awaited} still awaited · ${summary.skipped} skipped. Payday never moves money: only a confirmed salary payment starts a split. ${summary.transfersChecked} open transfer${summary.transfersChecked === 1 ? "" : "s"} reconciled.`}>
        <div className={styles.dialogBody}>
          <AdminTable columns={["Customer", "Month", "Status", "Detail"]}
            empty="No customer needed processing."
            rows={rows.map((result) => ({
              id: result.userId,
              cells: [
                result.email || "Email unavailable",
                result.period ?? "—",
                <Status tone={statusTone[result.status]}>{statusLabel[result.status]}</Status>,
                detail(result),
              ],
            }))} />
          {notDue > 0 && <p>{notDue} customer{notDue === 1 ? "" : "s"} not yet at this month’s payday.</p>}
        </div>
      </FormDialog>
    )}
  </>;
}
