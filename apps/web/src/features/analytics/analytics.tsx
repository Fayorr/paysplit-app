"use client";

import Image from "next/image";

import { AccountWorkspace } from "@/components/account-workspace";
import { Skeleton } from "@/components/skeleton";
import frame from "@/components/account-workspace.module.css";
import { CashFlowChart, SalaryPartition } from "@/features/dashboard/dashboard-charts";
import dashboard from "@/features/dashboard/dashboard.module.css";
import { useSandboxInsights } from "@/features/monnify-sandbox/use-sandbox-insights";
import { formatNaira } from "@/lib/money/naira";
import { useNow } from "@/lib/use-now";

import styles from "./analytics.module.css";

export function Analytics() {
  const sandbox = useSandboxInsights();
  const now = useNow();
  const summary = sandbox.status === "ready" ? sandbox.insights.summary : undefined;
  const loadingValue = sandbox.status === "loading" ? <Skeleton width={160} height="0.9em" /> : "—";
  const metrics = [
    {
      title: "Total Confirmed Inflow",
      value: summary === undefined ? loadingValue : formatNaira(summary?.depositedMinor ?? 0),
      description: "Sandbox salary deposits",
    },
    {
      title: "Total Funds Distributed",
      value: summary === undefined ? loadingValue : formatNaira((summary?.walletMinor ?? 0) + (summary?.beneficiaryMinor ?? 0)),
      description: "Sandbox Wallet allocations and disbursements",
    },
    { title: "Rule Execution Success", value: "—", description: "Execution success rate" },
    { title: "Monthly Target Attainment", value: "—", description: "Monthly allocation targets" },
  ];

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
            <CashFlowChart now={now} summary={summary} loading={sandbox.status === "loading"} />
            <SalaryPartition summary={summary} loading={sandbox.status === "loading"} />
          </div>
        </>
      )}
    </AccountWorkspace>
  );
}
