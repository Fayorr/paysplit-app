"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { Skeleton } from "@/components/skeleton";
import { formatNaira } from "@/lib/money/naira";
import type { SandboxInsightsState } from "@/types/pages/monnify-sandbox";

import styles from "./dashboard.module.css";

const hiddenKey = "paysplit:hide-balance";

function EyeIcon({ hidden }: { hidden: boolean }) {
  return (
    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15.58 12a3.58 3.58 0 1 1-7.16 0 3.58 3.58 0 0 1 7.16 0Z" />
      <path d="M12 20.27c3.53 0 6.82-2.08 9.11-5.68.9-1.41.9-3.78 0-5.19C18.82 5.8 15.53 3.72 12 3.72S5.18 5.8 2.89 9.4c-.9 1.41-.9 3.78 0 5.19 2.29 3.6 5.58 5.68 9.11 5.68Z" />
      {hidden && <path d="M3 3l18 18" />}
    </svg>
  );
}

export function SalaryBalance({ state }: { state: SandboxInsightsState }) {
  const insights = state.status === "ready" ? state.insights : null;
  const summary = insights?.summary;
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    setHidden(window.localStorage.getItem(hiddenKey) === "true");
  }, []);

  function toggle() {
    setHidden((current) => {
      window.localStorage.setItem(hiddenKey, String(!current));
      return !current;
    });
  }

  const amount = insights ? formatNaira(summary?.salaryBalanceMinor ?? 0)
    : state.status === "loading" ? <Skeleton width="min(220px, 30vw)" height="0.9em" /> : "—";

  return (
    <section className={styles.balance} aria-labelledby="salary-balance">
      <h2 id="salary-balance">{summary ? "Test Salary Account Balance" : "Salary Account Balance"}</h2>
      <div className={styles.balanceAmount}>
        <strong aria-live="polite">{hidden && insights ? "₦••••••" : amount}</strong>
        <button type="button" className={styles.balanceToggle} onClick={toggle} aria-pressed={hidden}
          aria-label={hidden ? "Show balance" : "Hide balance"}>
          <EyeIcon hidden={hidden} />
        </button>
      </div>
      {insights && !summary && (
        <p>Salary account pending {insights.isAdmin
          ? <Link href="/admin">Open deposit console</Link>
          : <Link href="/settings#salary-account">View Account Details</Link>}</p>
      )}
    </section>
  );
}
