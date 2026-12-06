"use client";

import type { Wallet } from "@paysplit/contracts/wallets";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import styles from "./dashboard.module.css";

const filters = ["All Transactions", "Wallets", "Beneficiaries"] as const;
const emptyActivity = {
  "All Transactions": "No activity yet",
  Wallets: "No Wallet activity yet",
  Beneficiaries: "No Beneficiary activity yet",
};

export function RecentActivity() {
  const [filter, setFilter] = useState<typeof filters[number]>("All Transactions");

  return (
    <section className={styles.activity} aria-labelledby="recent-activity">
      <div className={styles.insightHeading}>
        <h2 id="recent-activity">Recent Activity &amp; Splits</h2>
        <div className={styles.filters} aria-label="Activity type">
          {filters.map((name) => (
            <button key={name} type="button" aria-pressed={filter === name} onClick={() => setFilter(name)}>{name}</button>
          ))}
        </div>
      </div>
      <div className={styles.tableBox}>
        <table aria-label="Recent activity">
          <thead><tr>{["Destination / Rule", "Category", "Date", "Status", "Amount"].map((name) => <th key={name}>{name}</th>)}</tr></thead>
          <tbody><tr><td colSpan={5}>
            <strong>{emptyActivity[filter]}</strong>
            <p>Confirmed salary and split activity will appear here.</p>
          </td></tr></tbody>
        </table>
      </div>
    </section>
  );
}

export function WalletSummary({ wallets, loading, unavailable, create }: {
  wallets: Wallet[];
  loading: boolean;
  unavailable: boolean;
  create: () => void;
}) {
  return (
    <section className={styles.wallets} aria-labelledby="dashboard-wallets">
      <div className={styles.insightHeading}>
        <h2 id="dashboard-wallets">Wallets</h2>
        <Link href="/destinations" aria-label="View Wallets"><Image src="/dashboard/arrow.svg" width={24} height={24} alt="" /></Link>
      </div>
      {wallets.length > 0 ? (
        <ul className={styles.walletList}>
          {wallets.slice(0, 3).map(({ id, name, category, accent }) => {
            const icon = category === "Travel" ? "travel" : category === "Emergency" ? "emergency" : "wallet";
            return (
              <li key={id} data-accent={accent}>
                <Link href={`/destinations/wallets/${id}`}>
                  <span className={styles.walletGlyph}>
                    <Image src={`/wallets/${icon}.svg`} width={37} height={37} alt="" />
                  </span>
                  <span>{name}<small>{category}</small></span>
                  <strong>₦0.00</strong>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className={styles.walletEmpty}>
          {loading ? <p role="status">Loading Wallets…</p> : unavailable ? <p>Wallets unavailable.</p> : (
            <>
              <strong>No Wallets yet</strong>
              <button className={styles.primary} type="button" onClick={create}>Create Wallet</button>
            </>
          )}
        </div>
      )}
    </section>
  );
}
