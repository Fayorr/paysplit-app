"use client";

import type { AdminSalaryReceipt, AdminUser } from "@paysplit/contracts/admin";
import Image from "next/image";
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";

import { FormDialog } from "@/components/forms/form-dialog";
import { formatNaira } from "@/lib/money/naira";

import { adminName } from "./admin-shell";
import styles from "./admin.module.css";

const date = new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeZone: "Africa/Lagos" });
const regions = new Intl.DisplayNames(["en"], { type: "region", fallback: "code" });
export const pageSize = 10;

export function adminDate(value: string) {
  return date.format(new Date(value));
}

export function countryName(code: string | null) {
  return code ? regions.of(code) ?? code : "—";
}

export function ordinal(day: number) {
  const remainder = day % 10;
  const suffix = day >= 11 && day <= 13 ? "th" : ["th", "st", "nd", "rd"][remainder] ?? "th";
  return `${day}${suffix}`;
}

export function Status({ children, tone = "neutral" }: { children: ReactNode; tone?: "good" | "pending" | "neutral" }) {
  return <span className={styles.badge} data-tone={tone}>{children}</span>;
}

export function VerificationStatus({ user }: { user: AdminUser }) {
  switch (user.verification) {
    case "complete": return <Status tone="good">Sandbox verified</Status>;
    case "in_progress": return <Status tone="pending">In progress</Status>;
    case "unavailable": return <Status>Unavailable</Status>;
    default: return <Status>Unverified</Status>;
  }
}

export function AdminSearch({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <label className={styles.search}>
    <Image src="/account/search-muted.svg" width={20} height={20} alt="" />
    <input type="search" aria-label={label} placeholder="Search" value={value} onChange={(event) => onChange(event.target.value)} />
  </label>;
}

export function AdminPanel({ title, actions, footer, children, id }: {
  title: string; actions?: ReactNode; footer?: ReactNode; children: ReactNode; id?: string;
}) {
  return (
    <section className={styles.panel} id={id} aria-label={title}>
      <header className={styles.panelHeading}><h2>{title}</h2>{actions && <div>{actions}</div>}</header>
      {children}
      {footer && <footer className={styles.panelFooter}>{footer}</footer>}
    </section>
  );
}

export function AdminTable({ columns, rows, empty }: {
  columns: string[];
  rows: { id: string; cells: ReactNode[] }[];
  empty: string;
}) {
  return (
    <div className={styles.tableFrame} role="region" aria-label={`${columns[0]} table`} tabIndex={0}>
      <table className={styles.table}>
        <thead><tr>{columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr></thead>
        <tbody>
          {rows.map(({ id, cells }) => (
            <tr key={id}><th scope="row">{cells[0]}</th>{cells.slice(1).map((cell, index) => <td key={index}>{cell}</td>)}</tr>
          ))}
          {!rows.length && <tr><td className={styles.empty} colSpan={columns.length}>{empty}</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

export function UserIdentity({ user }: { user: AdminUser }) {
  return <span className={styles.tableIdentity}>
    <strong>{adminName(user.account)}</strong><small>{user.account.email || "Email unavailable"}</small>
  </span>;
}

export function UserLink({ user }: { user: AdminUser }) {
  return <Link className={styles.rowIcon} href={`/admin/users/${user.account.id}`} aria-label={`View ${adminName(user.account)}`}>
    <Image src="/auth/eye.svg" width={18} height={18} alt="" />
  </Link>;
}

export function Pagination({ page, total, onChange }: { page: number; total: number; onChange: (page: number) => void }) {
  const pages = Math.ceil(total / pageSize);
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  return <>
    <span>Showing {from}–{Math.min(page * pageSize, total)} of {total}</span>
    {pages > 1 && <nav className={styles.pagination} aria-label="Table pagination">
      <button type="button" aria-label="Previous page" disabled={page === 1} onClick={() => onChange(page - 1)}>‹</button>
      <span aria-current="page">{page} of {pages}</span>
      <button type="button" aria-label="Next page" disabled={page >= pages} onClick={() => onChange(page + 1)}>›</button>
    </nav>}
  </>;
}

const sourceLabel: Record<AdminSalaryReceipt["source"], string> = { monnify: "Monnify", simulated: "Simulated" };

export function SalaryReceiptTable({ receipts, users }: { receipts: AdminSalaryReceipt[]; users: AdminUser[] }) {
  const [selected, setSelected] = useState<AdminSalaryReceipt | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const names = new Map(users.map((user) => [user.account.id, adminName(user.account)]));
  const emails = new Map(users.map((user) => [user.account.id, user.account.email]));
  return <>
    <AdminTable columns={["Employee", "Pay ID", "Status", "Amount", "Action"]} empty="No salary payments to show."
      rows={receipts.map((receipt) => ({
        id: receipt.reference,
        cells: [
          <span className={styles.tableIdentity}>
            <strong>{names.get(receipt.userId ?? "") ?? "Unlinked account"}</strong>
            {emails.get(receipt.userId ?? "") && <small>{emails.get(receipt.userId ?? "")}</small>}
          </span>,
          <span title={`${sourceLabel[receipt.source]} · ${receipt.reference}`}>{receipt.reference}</span>,
          <Status tone="good">Completed</Status>,
          <strong className={styles.credit}>{formatNaira(receipt.amountMinor)}</strong>,
          <button className={styles.rowIcon} type="button" onClick={() => setSelected(receipt)} aria-label={`View receipt ${receipt.reference}`}>
            <Image src="/auth/eye.svg" width={18} height={18} alt="" />
          </button>,
        ],
      }))} />
    {selected && (
      <FormDialog dialog={dialog} title="Salary receipt" busy={false}
        description={selected.source === "monnify" ? "Monnify sandbox · provider confirmed" : "PaySplit sandbox · simulated deposit"}
        onClose={() => setSelected(null)}>
        <dl className={`${styles.dialogBody} ${styles.readout}`}>
          <div><dt>Recipient</dt><dd>{names.get(selected.userId ?? "") ?? "Unlinked account"}</dd></div>
          <div><dt>Source</dt><dd>{sourceLabel[selected.source]}</dd></div>
          <div><dt>{selected.source === "monnify" ? "Provider reference" : "Deposit reference"}</dt><dd>{selected.reference}</dd></div>
          <div><dt>Amount</dt><dd>{formatNaira(selected.amountMinor)}</dd></div>
          <div><dt>Confirmed</dt><dd>{adminDate(selected.verifiedAt)}</dd></div>
        </dl>
      </FormDialog>
    )}
  </>;
}

export function MetricCards({ metrics }: {
  metrics: { label: string; value: ReactNode; caption?: string; href?: string; cue?: string }[];
}) {
  return <div className={styles.metrics} data-count={metrics.length}>
    {metrics.map(({ label, value, caption, href, cue }) => {
      const content = <>
        <span className={styles.metricLabel}>{label}
          {href && <Image src="/wallets/view.svg" width={14} height={14} alt="" />}
        </span>
        <strong>{value}</strong>
        {(caption || cue) && <span className={styles.metricCaption}>
          {caption}{cue && <span className={styles.metricCue}>{cue}</span>}
        </span>}
      </>;
      return href
        ? <Link className={styles.metric} key={label} href={href}>{content}</Link>
        : <div className={styles.metric} key={label}>{content}</div>;
    })}
  </div>;
}

export function AdminHeading({ title, breadcrumbs, action }: { title: string; breadcrumbs?: ReactNode; action?: ReactNode }) {
  return <header className={styles.heading}>
    <div>
      <h1>{title}</h1>
      {breadcrumbs && <nav className={styles.breadcrumbs} aria-label="Breadcrumb">
        <Link href="/admin">Dashboard</Link><span aria-hidden="true">/</span>{breadcrumbs}
      </nav>}
    </div>
    {action}
  </header>;
}
