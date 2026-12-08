"use client";

import type { SandboxHistoryEntry } from "@paysplit/contracts/monnify-sandbox";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import { AccountWorkspace } from "@/components/account-workspace";
import frame from "@/components/account-workspace.module.css";
import { ActivityLedger } from "@/components/activity-ledger";
import { SplitAllocationBreakdown } from "@/features/split-rules/split-preview-dialog";
import { formatNaira } from "@/lib/money/naira";
import { activityCategory, activityStatus, formatActivityDate } from "@/lib/sandbox-activity";

import styles from "./transactions.module.css";

const filters = [
  { label: "All" },
  { label: "Wallet", kind: "wallet" },
  { label: "Beneficiary", kind: "beneficiary" },
  { label: "Splits", kind: "split" },
] as const;

function TransactionDetails({ entry, onClose }: { entry: SandboxHistoryEntry; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  return (
    <dialog ref={dialog} className={styles.receipt} aria-labelledby="receipt-title" onClose={onClose}>
      <header>
        <h2 id="receipt-title">{entry.split ? "Split Details" : "Transaction Details"}</h2>
        <button type="button" aria-label="Close details" onClick={() => dialog.current?.close()}>
          <Image src="/auth/close.svg" width={24} height={24} alt="" />
        </button>
      </header>
      <div className={styles.receiptBody}>
        <div className={styles.receiptAmount}>
          <p>{activityCategory[entry.kind]}</p>
          <strong>{formatNaira(entry.amountMinor)}</strong>
          <span>{activityStatus(entry)} · Sandbox</span>
        </div>
        <dl className={styles.receiptMetadata}>
          <div><dt>Destination</dt><dd>{entry.destinationName}</dd></div>
          <div><dt>Timestamp</dt><dd><time dateTime={entry.createdAt}>{formatActivityDate(entry.createdAt)}</time></dd></div>
          <div><dt>{entry.split ? "Source deposit reference" : "Transaction reference"}</dt><dd>{entry.id}</dd></div>
        </dl>
        {entry.split && <div className={styles.splitBreakdown}>
          <SplitAllocationBreakdown result={entry.split} availableMinor={entry.split.availableMinor} completed />
        </div>}
      </div>
    </dialog>
  );
}

export function Transactions() {
  const [selected, setSelected] = useState<SandboxHistoryEntry | null>(null);

  return (
    <AccountWorkspace title="Transactions" current="/transactions" action={(
      <button type="button" className={frame.primary} disabled>
        <Image src="/account/export-white.svg" width={16} height={16} alt="" /> Export Statement CSV
      </button>
    )}>
      {() => (
        <div className={frame.surface}>
          <ActivityLedger title="Transaction & Splits History" emptyTitle="No transactions yet" searchLabel="Search transactions"
            description="Salary deposits, Wallet allocations, and Beneficiary disbursements appear here."
            filters={filters} onSelect={setSelected} />
          {selected && <TransactionDetails entry={selected} onClose={() => setSelected(null)} />}
        </div>
      )}
    </AccountWorkspace>
  );
}
