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
  no_sandbox_account: "No sandbox salary account",
  no_payday: "No payday saved",
  no_salary: "No monthly salary saved",
  before_payday: "Payday not reached this month",
  kyc_incomplete: "KYC not complete",
  already_processed: "Already funded and split this month",
  no_active_rules: "Funded, but no active split rules",
  no_fundable_rules: "Funded, but no rule could be funded",
  balance_limit: "Sandbox balance limit reached",
  split_failed: "Split could not be confirmed",
  error: "Could not process. Try again",
};

const statusLabel: Record<PaydayRunResult["status"], string> = {
  split: "Funded & split", funded: "Funded", skipped: "Skipped", failed: "Failed",
};

const statusTone: Record<PaydayRunResult["status"], "good" | "pending" | "neutral"> = {
  split: "good", funded: "pending", skipped: "neutral", failed: "neutral",
};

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
      setError(caught instanceof ApiRequestError ? caught.message : "Could not run payday automation.");
    } finally {
      setBusy(false);
    }
  }

  // Customers who are simply not due yet are noise; keep everything that needs attention or changed.
  const rows = summary?.results.filter((result) => result.reason !== "before_payday") ?? [];
  const notDue = (summary?.results.length ?? 0) - rows.length;

  return <>
    <button type="button" className={styles.outline} disabled={busy} onClick={run}>
      {busy ? "Running payday…" : "Run payday automation"}
    </button>
    {error && <p role="alert">{error}</p>}
    {summary && (
      <FormDialog dialog={dialog} title="Payday automation" busy={false} onClose={() => setSummary(null)}
        description={`${summary.funded} funded · ${summary.split} split · ${summary.skipped} skipped · ${summary.failed} failed`}>
        <div className={styles.dialogBody}>
          <AdminTable columns={["Customer", "Month", "Salary", "Result", "Detail"]}
            empty="No customer needed processing."
            rows={rows.map((result) => ({
              id: result.userId,
              cells: [
                result.email || "Email unavailable",
                result.period ?? "—",
                result.amountMinor ? formatNaira(result.amountMinor) : "—",
                <Status tone={statusTone[result.status]}>{statusLabel[result.status]}</Status>,
                result.reason ? reasons[result.reason] : "Salary deposited and split by active rules",
              ],
            }))} />
          {notDue > 0 && <p>{notDue} customer{notDue === 1 ? "" : "s"} not yet at this month’s payday.</p>}
        </div>
      </FormDialog>
    )}
  </>;
}
