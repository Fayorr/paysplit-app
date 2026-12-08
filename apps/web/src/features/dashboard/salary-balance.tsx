"use client";

import type { SandboxOverview } from "@paysplit/contracts/monnify-sandbox";
import Link from "next/link";
import { useEffect, useState } from "react";

import { getSandboxOverview } from "@/lib/api/monnify-sandbox";
import { formatNaira } from "@/lib/money/naira";

import styles from "./dashboard.module.css";

export function SalaryBalance() {
  const [overview, setOverview] = useState<SandboxOverview | null>(null);

  useEffect(() => {
    const request = new AbortController();
    getSandboxOverview(request.signal).then(setOverview).catch(() => {});
    return () => request.abort();
  }, []);

  const ledger = overview?.ledger;

  return (
    <section className={styles.balance} aria-labelledby="salary-balance">
      <h2 id="salary-balance">{ledger ? "Test Salary Account Balance" : "Salary Account Balance"}</h2>
      <strong>{ledger ? formatNaira(ledger.balanceMinor) : "₦0.00"}</strong>
      {ledger ? (
        <Link href="/dashboard/disbursements" className={`${styles.primary} ${styles.sandboxAction}`}>Sandbox disbursements</Link>
      ) : (
        <p>Salary account pending {overview?.isAdmin
          ? <Link href="/admin">Open deposit console</Link>
          : <Link href="/settings#salary-account">View Account Details</Link>}</p>
      )}
    </section>
  );
}
