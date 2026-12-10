"use client";

import type { Wallet } from "@paysplit/contracts/wallets";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import { LoadingStatus, Skeleton } from "@/components/skeleton";
import { formatNaira } from "@/lib/money/naira";
import { activityCategory, activityCategoryLabel, activityStatus, formatActivityDate } from "@/lib/sandbox-activity";
import type { SandboxInsightsState } from "@/types/pages/monnify-sandbox";

import styles from "./dashboard.module.css";

const filters = ["All Transactions", "Wallets", "Beneficiaries"] as const;
const emptyActivity = {
  "All Transactions": "No activity yet",
  Wallets: "No Wallet activity yet",
  Beneficiaries: "No Beneficiary activity yet",
};

export function RecentActivity({ state }: { state: SandboxInsightsState }) {
  const [filter, setFilter] = useState<typeof filters[number]>("All Transactions");
  const kind = filter === "Wallets" ? "wallet" : filter === "Beneficiaries" ? "beneficiary" : null;
  const entries = state.status === "ready"
    ? state.insights.summary?.recentActivity.filter((entry) => !kind || entry.kind === kind) ?? []
    : [];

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
      {state.status === "loading" && <LoadingStatus label="Loading activity…" />}
      <div className={styles.tableBox}>
        <table aria-label="Recent activity">
          <thead><tr>{["Destination / Rule", "Category", "Date", "Status", "Amount"].map((name) => <th key={name}>{name}</th>)}</tr></thead>
          <tbody>
            {entries.map((entry) => (
              <tr key={`${entry.kind}:${entry.id}`} className={styles.activityRow}>
                <td>{entry.destinationName}</td>
                <td>{activityCategoryLabel(entry)}</td>
                <td><time dateTime={entry.createdAt}>{formatActivityDate(entry.createdAt)}</time></td>
                <td>{activityStatus(entry)}</td>
                <td>{formatNaira(entry.amountMinor)}</td>
              </tr>
            ))}
            {state.status === "loading" && [0, 1, 2].map((row) => (
              <tr key={`skeleton-${row}`} className={styles.activityRow} aria-hidden="true">
                {[120, 110, 110, 70, 64].map((width, cell) => <td key={cell}><Skeleton width={width} height={14} /></td>)}
              </tr>
            ))}
            {entries.length === 0 && state.status !== "loading" && <tr><td colSpan={5}>
              {state.status === "error" ? <p>Activity unavailable.</p>
                : <><strong>{emptyActivity[filter]}</strong><p>Confirmed salary and split activity will appear here.</p></>}
            </td></tr>}
          </tbody>
        </table>
      </div>
      {state.status === "ready" && Boolean(state.insights.summary?.recentActivity.length) &&
        <Link className={styles.historyLink} href="/transactions">View transaction history</Link>}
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
      {loading ? (<>
        <LoadingStatus label="Loading Wallets…" />
        <ul className={styles.walletList} aria-hidden="true">
          {[0, 1, 2].map((row) => <li key={row}><Skeleton block height={62} radius={14} /></li>)}
        </ul>
      </>) : wallets.length > 0 ? (
        <ul className={styles.walletList}>
          {wallets.slice(0, 3).map(({ id, name, category, accent, sandboxBalanceMinor }) => {
            const icon = category === "Travel" ? "travel" : category === "Emergency" ? "emergency" : "wallet";
            return (
              <li key={id} data-accent={accent}>
                <Link href={`/destinations/wallets/${id}`}>
                  <span className={styles.walletGlyph}>
                    <Image src={`/wallets/${icon}.svg`} width={37} height={37} alt="" />
                  </span>
                  <span>{name}<small>{category}</small></span>
                  <strong>{formatNaira(sandboxBalanceMinor ?? 0)}</strong>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className={styles.walletEmpty}>
          {unavailable ? <p>Wallets unavailable.</p> : (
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
