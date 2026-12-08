import Link from "next/link";

import { formatNaira } from "@/lib/money/naira";
import type { SandboxInsightsState } from "@/types/pages/monnify-sandbox";

import styles from "./dashboard.module.css";

export function SalaryBalance({ state }: { state: SandboxInsightsState }) {
  const insights = state.status === "ready" ? state.insights : null;
  const summary = insights?.summary;

  return (
    <section className={styles.balance} aria-labelledby="salary-balance">
      <h2 id="salary-balance">{summary ? "Test Salary Account Balance" : "Salary Account Balance"}</h2>
      <strong>{insights ? formatNaira(summary?.salaryBalanceMinor ?? 0) : "—"}</strong>
      {summary && (
        <Link href="/dashboard/disbursements" className={`${styles.primary} ${styles.sandboxAction}`}>Sandbox disbursements</Link>
      )}
      {insights && !summary && (
        <p>Salary account pending {insights.isAdmin
          ? <Link href="/admin">Open deposit console</Link>
          : <Link href="/settings#salary-account">View Account Details</Link>}</p>
      )}
    </section>
  );
}
