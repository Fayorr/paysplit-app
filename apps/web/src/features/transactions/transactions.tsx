"use client";

import Image from "next/image";
import { useRef, useState } from "react";

import { AccountWorkspace } from "@/components/account-workspace";
import frame from "@/components/account-workspace.module.css";
import table from "@/components/financial-table.module.css";

import styles from "./transactions.module.css";

const filters = ["All", "Wallet", "Beneficiary"] as const;
const headings = ["Reference", "Destination", "Category", "Date", "Status", "Amount"];

export function Transactions() {
  const [filter, setFilter] = useState<typeof filters[number]>("All");
  const [query, setQuery] = useState("");
  const receipt = useRef<HTMLDialogElement>(null);

  return (
    <AccountWorkspace title="Transactions" current="/transactions" action={(
      <button type="button" className={frame.primary} disabled>
        <Image src="/account/export-white.svg" width={16} height={16} alt="" /> Export Statement CSV
      </button>
    )}>
      {() => (
        <div className={frame.surface}>
          <section className={table.ledger} aria-labelledby="history-title">
            <header className={table.controls}>
              <h2 id="history-title">Transaction &amp; Splits History</h2>
              <div>
                <label className={table.search}>
                  <Image src="/account/search-muted.svg" width={20} height={20} alt="" />
                  <input type="search" aria-label="Search transactions" value={query} placeholder="Search"
                    onChange={(event) => setQuery(event.target.value)} />
                </label>
                <div className={table.filters} role="group" aria-label="Destination type">
                  {filters.map((item) => (
                    <button key={item} type="button" aria-pressed={filter === item} onClick={() => setFilter(item)}>{item}</button>
                  ))}
                </div>
              </div>
            </header>
            <div className={table.tableWrap} role="region" aria-label="Transaction history table" tabIndex={0}>
              <table>
                <thead><tr>{headings.map((item) => <th scope="col" key={item}>{item}</th>)}</tr></thead>
                <tbody>
                  <tr>
                    <td colSpan={headings.length}>
                      <strong>{query.trim() ? "No matching transactions" : filter === "All" ? "No transactions yet" : `No ${filter} transactions yet`}</strong>
                      <p>Confirmed deposits and splits will appear here. Statements and receipts become available once you have activity.</p>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <footer className={table.footer}>
              <span>0 activity entries</span>
              <button type="button" onClick={() => receipt.current?.showModal()}>Preview receipt</button>
            </footer>
          </section>
          <dialog ref={receipt} className={styles.receipt} aria-labelledby="receipt-title">
            <header>
              <h2 id="receipt-title">Transaction Details</h2>
              <button type="button" aria-label="Close receipt" onClick={() => receipt.current?.close()}>
                <Image src="/auth/close.svg" width={24} height={24} alt="" />
              </button>
            </header>
            <div className={styles.receiptBody}>
              <div className={styles.receiptAmount}><p>Total Disbursed Amount</p><strong>—</strong><span>Receipt preview</span></div>
              <dl>{["Recipient / Destination", "Destination Type", "Timestamp", "Settlement Reference"].map((label) => (
                <div key={label}><dt>{label}</dt><dd>—</dd></div>
              ))}</dl>
            </div>
            <footer><button type="button" disabled><Image src="/account/export-dark.svg" width={16} height={16} alt="" /> Export</button></footer>
          </dialog>
        </div>
      )}
    </AccountWorkspace>
  );
}
