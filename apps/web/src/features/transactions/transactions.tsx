"use client";

import type { BeneficiaryTransferDetail, SandboxHistoryEntry } from "@paysplit/contracts/monnify-sandbox";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import { AccountWorkspace } from "@/components/account-workspace";
import frame from "@/components/account-workspace.module.css";
import { ActivityLedger } from "@/components/activity-ledger";
import { SplitAllocationBreakdown } from "@/features/split-rules/split-preview-dialog";
import { ApiRequestError } from "@/lib/api/client";
import {
  getBeneficiaryTransfer, receiptUrl, retryBeneficiaryTransfer, returnBeneficiaryTransfer, statementUrl,
} from "@/lib/api/monnify-sandbox";
import { formatNaira } from "@/lib/money/naira";
import {
  activityCategoryLabel, activityStatus, formatActivityDate, hasReceipt, transferStatusLabel,
} from "@/lib/sandbox-activity";

import styles from "./transactions.module.css";

const filters = [
  { label: "All" },
  { label: "Salary", kind: "deposit" },
  { label: "Wallet", kind: "wallet" },
  { label: "Beneficiary", kind: "beneficiary" },
  { label: "Splits", kind: "split" },
] as const;

function useModal(onClose: () => void) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);
  return { dialog, props: { ref: dialog, onClose } };
}

const providerLabel: Record<string, string> = { monnify: "Monnify", simulated: "Simulated payout", legacy: "a retired provider" };

/** FR-28: transfer status, every provider attempt, and the safe next steps for a failed transfer. */
function TransferPanel({ id, onChanged }: { id: string; onChanged: () => void }) {
  const [transfer, setTransfer] = useState<BeneficiaryTransferDetail | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const request = new AbortController();
    getBeneficiaryTransfer(id, request.signal).then(setTransfer, () => {
      if (!request.signal.aborted) setError("Could not load the transfer status.");
    });
    return () => request.abort();
  }, [id]);

  async function act(action: (id: string) => Promise<BeneficiaryTransferDetail>) {
    setBusy(true);
    setError(null);
    try {
      setTransfer(await action(id));
      onChanged();
    } catch (failure) {
      setError(failure instanceof ApiRequestError ? failure.message : "The transfer could not be updated.");
    } finally {
      setBusy(false);
    }
  }

  if (!transfer) return <div className={styles.transfer}>{error ? <p role="alert">{error}</p> : <p role="status">Loading transfer…</p>}</div>;
  const uncertain = ["pending", "processing", "retrying"].includes(transfer.status);
  return (
    <div className={styles.transfer}>
      <h3>Transfer to {transfer.beneficiaryName}</h3>
      <p>{transfer.bankName} •••• {transfer.accountLastFour} · {transferStatusLabel[transfer.status]} · via {providerLabel[transfer.provider] ?? transfer.provider}</p>
      {transfer.provider === "simulated" && <p role="note"><strong>Simulated payout.</strong> PaySplit marked this beneficiary as credited
        for the demo; no real money moved.</p>}
      {uncertain && (transfer.lastError?.startsWith("Waiting for")
        ? <p>{transfer.lastError}</p>
        : <p>Waiting for the payout provider to confirm. PaySplit checks again automatically and never sends a second payment for the same instruction.</p>)}
      {transfer.status === "failed" && <p>{transfer.lastError ?? "The provider declined this transfer."} The money is held for this transfer until you retry or return it.
        {/insufficient (funds|balance)/i.test(transfer.lastError ?? "") && transfer.canRetry
          ? " PaySplit retries it automatically once the payout balance is topped up." : ""}</p>}
      {transfer.status === "reversed" && <p>The money was returned to your salary account.</p>}
      {transfer.history.length > 0 && <ol>
        {transfer.history.map((attempt) => (
          <li key={attempt.attempt}>Attempt {attempt.attempt}: {attempt.status}{attempt.providerStatus ? ` (${attempt.providerStatus})` : ""}
            {attempt.detail ? `. ${attempt.detail}` : ""} · ref {attempt.reference}</li>
        ))}
      </ol>}
      {error && <p role="alert">{error}</p>}
      {(transfer.canRetry || transfer.canReturn) && <div className={styles.actions}>
        {transfer.canRetry && <button type="button" className={`${styles.actionButton} ${styles.actionPrimary}`} disabled={busy}
          onClick={() => void act(retryBeneficiaryTransfer)}>{busy ? "Working…" : "Retry transfer"}</button>}
        {transfer.canReturn && <button type="button" className={styles.actionButton} disabled={busy}
          onClick={() => void act(returnBeneficiaryTransfer)}>Return to salary account</button>}
      </div>}
    </div>
  );
}

/** Allocations show what was planned; this shows where each beneficiary transfer actually ended up. */
function SplitTransfers({ entry }: { entry: SandboxHistoryEntry }) {
  const split = entry.split!;
  const transfers = split.allocations.flatMap((item) => {
    if (item.destination.kind !== "beneficiary" || item.outcome !== "planned") return [];
    const movementId = split.movementIds?.[`beneficiary:${item.destination.id}`];
    const status = movementId ? split.outcome?.transferStatuses[movementId] : undefined;
    return [{ key: item.destination.id, name: item.destinationName, amount: item.allocatedMinor, status }];
  });
  if (!transfers.length) return null;
  return (
    <div className={styles.transfer}>
      <h3>Beneficiary transfers</h3>
      <ol>{transfers.map((transfer) => (
        <li key={transfer.key}>{transfer.name}: {formatNaira(transfer.amount)} · {transfer.status && transfer.status !== "skipped"
          ? transferStatusLabel[transfer.status] : "Successful"}</li>
      ))}</ol>
      {split.outcome && split.outcome.status !== "successful" && <p>
        Delivered {formatNaira(split.outcome.deliveredMinor)} of {formatNaira(split.allocatedMinor)} allocated.
        Open a transfer in the list to retry it or return it to your salary account.
      </p>}
    </div>
  );
}

function TransactionDetails({ entry, onClose, onChanged }: { entry: SandboxHistoryEntry; onClose: () => void; onChanged: () => void }) {
  const { dialog, props } = useModal(onClose);
  return (
    <dialog {...props} className={styles.receipt} aria-labelledby="receipt-title">
      <header>
        <h2 id="receipt-title">{entry.split ? "Split Details" : "Transaction Details"}</h2>
        <button type="button" aria-label="Close details" onClick={() => dialog.current?.close()}>
          <Image src="/auth/close.svg" width={24} height={24} alt="" />
        </button>
      </header>
      <div className={styles.receiptBody}>
        <div className={styles.receiptAmount}>
          <p>{activityCategoryLabel(entry)}</p>
          <strong>{formatNaira(entry.amountMinor)}</strong>
          <span>{activityStatus(entry)} · Sandbox</span>
        </div>
        <dl className={styles.receiptMetadata}>
          <div><dt>{entry.kind === "deposit" ? "Credited to" : "Destination"}</dt><dd>{entry.destinationName}</dd></div>
          {entry.kind === "deposit" && <div><dt>Source</dt><dd>{entry.source === "monnify" ? "Employer payment via Monnify" : "Sandbox test pay-in"}</dd></div>}
          <div><dt>Timestamp</dt><dd><time dateTime={entry.createdAt}>{formatActivityDate(entry.createdAt)}</time></dd></div>
          <div><dt>{entry.split ? "Source deposit reference" : "Transaction reference"}</dt><dd>{entry.id}</dd></div>
          {entry.providerReference && <div><dt>Provider reference</dt><dd>{entry.providerReference}</dd></div>}
          {entry.split && <div><dt>Started</dt><dd>{entry.trigger === "automatic" ? "Automatically, when salary was confirmed" : "Manually, with Run Now"}</dd></div>}
        </dl>
        {hasReceipt(entry) && <div className={styles.actions}>
          <a className={styles.actionLink} href={receiptUrl(entry.id)} download>Download receipt (PDF)</a>
        </div>}
        {entry.kind === "beneficiary" && <TransferPanel id={entry.id} onChanged={onChanged} />}
        {entry.split && <div className={styles.splitBreakdown}>
          <SplitAllocationBreakdown result={entry.split} availableMinor={entry.split.availableMinor} completed />
        </div>}
        {entry.split && <SplitTransfers entry={entry} />}
      </div>
    </dialog>
  );
}

function lagosToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
}

function StatementDialog({ onClose }: { onClose: () => void }) {
  const { dialog, props } = useModal(onClose);
  const today = lagosToday();
  const [from, setFrom] = useState(`${today.slice(0, 8)}01`);
  const [to, setTo] = useState(today);
  const valid = Boolean(from && to && from <= to);
  return (
    <dialog {...props} className={styles.receipt} aria-labelledby="statement-title">
      <header>
        <h2 id="statement-title">Download statement</h2>
        <button type="button" aria-label="Close" onClick={() => dialog.current?.close()}>
          <Image src="/auth/close.svg" width={24} height={24} alt="" />
        </button>
      </header>
      <div className={styles.statementForm}>
        <label>From<input type="date" value={from} max={to} onChange={(event) => setFrom(event.target.value)} /></label>
        <label>To<input type="date" value={to} min={from} max={today} onChange={(event) => setTo(event.target.value)} /></label>
        <p>Totals are calculated from the ledger: opening balance plus salary received, minus allocations and transfers, equals the closing balance.</p>
        <div className={styles.actions}>
          <a className={`${styles.actionLink}`} aria-disabled={!valid} href={valid ? statementUrl(from, to, "csv") : undefined} download>Download CSV</a>
          <a className={`${styles.actionLink}`} aria-disabled={!valid} href={valid ? statementUrl(from, to, "pdf") : undefined} download>Download PDF</a>
        </div>
      </div>
    </dialog>
  );
}

export function Transactions() {
  const [selected, setSelected] = useState<SandboxHistoryEntry | null>(null);
  const [statementOpen, setStatementOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  return (
    <AccountWorkspace title="Transactions" current="/transactions" action={(
      <button type="button" className={frame.primary} onClick={() => setStatementOpen(true)}>
        <Image src="/account/export-white.svg" width={16} height={16} alt="" /> Export Statement
      </button>
    )}>
      {() => (
        <div className={frame.surface}>
          <ActivityLedger title="Transaction & Splits History" emptyTitle="No transactions yet" searchLabel="Search transactions"
            description="Salary received, Wallet allocations, and Beneficiary transfers appear here." advanced refreshKey={refreshKey}
            filters={filters} onSelect={setSelected} />
          {selected && <TransactionDetails entry={selected} onClose={() => setSelected(null)}
            onChanged={() => setRefreshKey((key) => key + 1)} />}
          {statementOpen && <StatementDialog onClose={() => setStatementOpen(false)} />}
        </div>
      )}
    </AccountWorkspace>
  );
}
