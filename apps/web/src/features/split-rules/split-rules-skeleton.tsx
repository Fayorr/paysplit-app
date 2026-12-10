"use client";

import Link from "next/link";

import { CustomerHeader } from "@/components/customer-header";
import { LoadingStatus, Skeleton } from "@/components/skeleton";
import { PaydayCardSkeleton } from "@/features/salary-preferences/payday-card";

import { AllocationSummary } from "./allocation-summary";
import styles from "./split-rules.module.css";

const columns = ["Rule Name", "Destination", "Method", "Date Created", "Monthly Allocation", "Priority", "Status", "Action"];

/**
 * Holds space for the page actions (Sandbox disbursements, Run Now, Preview split, Add New Rule), which depend on
 * the loaded rules. On phones they wrap onto two rows, so leaving them out would push the page down on load.
 */
export function TitleActionsSkeleton() {
  return <>{[197, 92, 120, 150].map((width) => <Skeleton key={width} width={width} height={44} radius={12} />)}</>;
}

/** The "All Salary Rules" section while the rules load. */
export function RulesSectionSkeleton() {
  return (
    <section className={styles.rules} aria-labelledby="rules-title">
      <header className={styles.rulesHeader}>
        <h2 id="rules-title">All Salary Rules</h2>
        <div className={styles.titleActions} aria-hidden="true">
          <Skeleton width={180} height={40} radius={12} /><Skeleton width={200} height={36} radius={12} />
        </div>
      </header>
      <div className={styles.tableScroll} aria-hidden="true">
        <table>
          <thead><tr>{columns.map((column) => <th scope="col" key={column}>{column}</th>)}</tr></thead>
          <tbody>
            {[0, 1].map((row) => (
              <tr key={row}>
                {[90, 100, 50, 90, 80, 20, 60].map((width, cell) => (
                  <td key={cell}><Skeleton width={width} height={cell === 1 ? 30 : 14} /></td>
                ))}
                <td><div className={styles.ruleActions}><Skeleton width={60} height={28} /></div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={styles.rulesFoot}><Skeleton width={170} height={14} /></p>
    </section>
  );
}

/** The whole Split Rules page while it loads, for route loading states. */
export function SplitRulesSkeleton({ manageRule = false }: { manageRule?: boolean }) {
  return (
    <div className={styles.screen}>
      <CustomerHeader current="/split-rules" />
      <main className={styles.main}>
        <div className={styles.titleBar}>
          <div>
            <h1>Split Rules</h1>
            <nav aria-label="Breadcrumb">
              <Link href="/dashboard">Dashboard</Link><span aria-hidden="true">/</span>
              {manageRule
                ? <><Link href="/split-rules">Split Rules</Link><span aria-hidden="true">/</span><span aria-current="page">Manage Rule</span></>
                : <span aria-current="page">Split Rules</span>}
            </nav>
          </div>
          <div className={styles.titleActions} aria-hidden="true"><TitleActionsSkeleton /></div>
        </div>
        <p className={styles.notice} role="status" />
        <LoadingStatus label="Loading split rules…" />
        <div className={styles.panel}>
          <AllocationSummary result={null} hasActiveRules={false} monthlySalary={{ status: "loading" }} loading />
          <RulesSectionSkeleton />
          <PaydayCardSkeleton location="split-rules" />
        </div>
      </main>
    </div>
  );
}
