"use client";

import Image from "next/image";

import { AccountWorkspace } from "@/components/account-workspace";
import frame from "@/components/account-workspace.module.css";
import { CashFlowChart, SalaryPartition } from "@/features/dashboard/dashboard-charts";
import dashboard from "@/features/dashboard/dashboard.module.css";

import styles from "./analytics.module.css";

const metrics = [
  { title: "Total Confirmed Inflow", value: "₦0.00", description: "No confirmed deposits" },
  { title: "Total Funds Distributed", value: "₦0.00", description: "No settled splits" },
  { title: "Rule Execution Success", value: "—", description: "No rules have run yet" },
  { title: "Monthly Target Attainment", value: "—", description: "No confirmed allocations yet" },
] as const;

export function Analytics() {
  return (
    <AccountWorkspace title="Analytics" action={(
      <button type="button" className={frame.primary} disabled>
        <Image src="/account/export-white.svg" width={16} height={16} alt="" /> Export
      </button>
    )}>
      {() => (
        <>
          <div className={styles.metrics}>
            {metrics.map(({ title, value, description }) => (
              <section className={styles.metric} key={title}>
                <h2>{title}</h2><strong>{value}</strong><p>{description}</p>
              </section>
            ))}
          </div>
          <div className={`${dashboard.insights} ${styles.charts}`}>
            <CashFlowChart now={new Date()} />
            <SalaryPartition />
          </div>
        </>
      )}
    </AccountWorkspace>
  );
}
