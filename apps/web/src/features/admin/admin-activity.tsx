"use client";

import type { AdminPayIn, AdminUser } from "@paysplit/contracts/admin";
import { useCallback, useState } from "react";

import { listAdminPayIns, readAdminAuditLog } from "@/lib/api/admin";
import { formatNaira } from "@/lib/money/naira";

import { AdminPanel, AdminTable, Status } from "./admin-tables";
import { useAdminResource } from "./use-admin-resource";
import styles from "./admin.module.css";

const lagos = new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" });
const payInLabel: Record<AdminPayIn["status"], string> = {
  confirmed: "Confirmed", split: "Confirmed & split", no_split: "Confirmed, not split", failed: "Split failed",
};
const outcomeLabel: Record<string, string> = {
  planned: "Allocated", insufficient_funds: "Skipped: insufficient funds", below_one_kobo: "Skipped: below ₦0.01",
};

const transferLabel: Record<string, string> = {
  pending: "Transfer pending", processing: "Transfer processing", retrying: "Transfer retrying",
  successful: "Paid", failed: "Transfer failed", reversed: "Returned to salary",
};

function allocationStatus(payIn: AdminPayIn, item: NonNullable<AdminPayIn["result"]>["allocations"][number]) {
  if (item.outcome !== "planned") return outcomeLabel[item.outcome] ?? item.outcome;
  if (item.destination.kind === "wallet") return "Allocated";
  const movementId = payIn.result?.movementIds?.[`beneficiary:${item.destination.id}`];
  const status = movementId ? payIn.transferStatuses[movementId] : undefined;
  return status ? transferLabel[status] ?? status : "Paid";
}

/** FR-32: every admin test pay-in, with the split it started. FR-26/33: the audit trail. */
export function AdminActivity({ users, revision }: { users: AdminUser[]; revision: number }) {
  const loadPayIns = useCallback((signal: AbortSignal) => listAdminPayIns(signal), []);
  const loadAudit = useCallback((signal: AbortSignal) => readAdminAuditLog(signal), []);
  const payIns = useAdminResource(loadPayIns, revision).state;
  const audit = useAdminResource(loadAudit, revision).state;
  const [open, setOpen] = useState<AdminPayIn | null>(null);
  const email = (id: string | null) => users.find((user) => user.account.id === id)?.account.email ?? (id ? `${id.slice(0, 8)}…` : "System");

  return (
    <div className={`${styles.surface} ${styles.twoPanels}`}>
      <AdminPanel title="Test Pay-ins and Splits">
        {payIns.status === "error" ? <p role="alert">{payIns.message}</p> : <AdminTable
          columns={["Customer", "Amount", "Time", "Result", "Details"]}
          empty={payIns.status === "loading" ? "Loading pay-ins…" : "No test pay-ins yet."}
          rows={(payIns.status === "ready" ? payIns.data : []).slice(0, 10).map((payIn) => ({
            id: payIn.depositId,
            cells: [
              email(payIn.userId), formatNaira(payIn.amountMinor), lagos.format(new Date(payIn.createdAt)),
              <Status tone={payIn.status === "split" ? "good" : payIn.status === "failed" ? "neutral" : "pending"}>{payInLabel[payIn.status]}</Status>,
              <button type="button" className={styles.outline} onClick={() => setOpen(open?.depositId === payIn.depositId ? null : payIn)}>
                {open?.depositId === payIn.depositId ? "Hide" : "Open"}
              </button>,
            ],
          }))} />}
        {open && <div className={styles.dialogBody}>
          <p>Reference <strong>{open.providerReference}</strong> by {email(open.adminId)}. {open.detail ?? ""}</p>
          {open.result ? <table className={styles.payInResult}>
            <thead><tr><th scope="col">Priority</th><th scope="col">Destination</th><th scope="col">Requested</th><th scope="col">Allocated</th><th scope="col">Status</th></tr></thead>
            <tbody>{open.result.allocations.map((item) => (
              <tr key={`${item.destination.kind}:${item.destination.id}`}>
                <td>{item.priority}</td><td>{item.destinationName} ({item.ruleName})</td><td>{formatNaira(item.requestedMinor)}</td>
                <td>{formatNaira(item.allocatedMinor)}</td><td>{allocationStatus(open, item)}</td>
              </tr>
            ))}</tbody>
            <tfoot><tr><td colSpan={5}>Confirmed {formatNaira(open.amountMinor)} · allocated {formatNaira(open.result.allocatedMinor)} · remaining {formatNaira(open.result.remainingMinor)}</td></tr></tfoot>
          </table> : <p>No split ran for this pay-in.</p>}
        </div>}
      </AdminPanel>
      <AdminPanel title="Audit Log">
        {audit.status === "error" ? <p role="alert">{audit.message}</p> : <AdminTable
          columns={["Action", "Actor", "Customer", "Time"]}
          empty={audit.status === "loading" ? "Loading audit log…" : "No audited actions yet."}
          rows={(audit.status === "ready" ? audit.data : []).slice(0, 15).map((entry) => ({
            id: String(entry.id),
            cells: [entry.action, email(entry.actorId), entry.userId ? email(entry.userId) : "—", lagos.format(new Date(entry.createdAt))],
          }))} />}
      </AdminPanel>
    </div>
  );
}
