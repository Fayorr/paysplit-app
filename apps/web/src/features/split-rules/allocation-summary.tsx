import type { SplitPreview } from "@paysplit/contracts/split-rules";
import Link from "next/link";

import { Skeleton } from "@/components/skeleton";
import { formatNaira } from "@/lib/money/naira";
import type { MonthlySalaryState } from "@/types/pages/split-rules";

import styles from "./split-rules.module.css";

const colors = ["#33a7f5", "#1f6c8c", "#121212", "#7f4fc7", "#14787b", "#1b456f"];

export function AllocationSummary({ result, hasActiveRules, monthlySalary, loading = false }: {
  result: SplitPreview | null;
  hasActiveRules: boolean;
  monthlySalary: MonthlySalaryState;
  /** Rules or salary are still loading: amounts show as placeholders. */
  loading?: boolean;
}) {
  const pending = loading && !result;
  const amount = (value: number | undefined, width: number) =>
    value !== undefined ? formatNaira(value) : pending ? <Skeleton width={width} height="0.9em" /> : "—";
  const items = result?.allocations.filter((item) => item.allocatedMinor > 0) ?? [];
  const allocatedPercentage = result ? Math.round(result.allocatedMinor / result.amountMinor * 100) : 0;

  return (
    <section className={styles.summary} aria-labelledby="allocation-heading">
      <div className={styles.summaryValues}>
        <div>
          <h2 id="allocation-heading">Monthly Salary Baseline</h2>
          <strong>{amount(result?.amountMinor, 170)}</strong>
        </div>
        <dl>
          <div><dt>Total Allocated</dt><dd>{amount(result?.allocatedMinor, 90)}</dd></div>
          <div><dt>Salary Remaining</dt><dd>{amount(result?.remainingMinor, 90)}</dd></div>
        </dl>
      </div>
      <div className={styles.summaryProgress}>
        <p aria-live="polite">
          {result
            ? hasActiveRules ? `Allocation progress: ${allocatedPercentage}% of your monthly salary`
              : "Activate a rule to allocate part of your monthly salary."
            : pending || monthlySalary.status === "loading" ? <Skeleton width={260} height={14} />
            : monthlySalary.status === "error" ? "Could not load your monthly salary. Refresh to try again."
            : <><Link href="/dashboard?setup=1">Add your monthly salary</Link> to calculate allocations.</>}
        </p>
        <div className={styles.allocationBar} aria-hidden="true">
          {result && items.map(({ destination, allocatedMinor }, index) => (
            <span key={`${destination.kind}-${destination.id}`}
              style={{ width: `${allocatedMinor / result.amountMinor * 100}%`, backgroundColor: colors[index % colors.length] }} />
          ))}
        </div>
        {pending && <ul className={styles.allocationLegend} aria-hidden="true"><li><Skeleton width={320} height={12} radius={8} /></li></ul>}
        {result && (
          <ul className={styles.allocationLegend} aria-label="Monthly allocations">
            {items.map(({ destination, destinationName, allocatedMinor }, index) => (
              <li key={`${destination.kind}-${destination.id}`}>
                <span style={{ backgroundColor: colors[index % colors.length] }} />
                {destinationName} · {formatNaira(allocatedMinor)}
              </li>
            ))}
            <li><span /> Salary remaining · {formatNaira(result.remainingMinor)}</li>
          </ul>
        )}
      </div>
    </section>
  );
}
