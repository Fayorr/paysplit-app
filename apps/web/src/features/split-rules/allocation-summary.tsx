import type { SplitPreview } from "@paysplit/contracts/split-rules";
import Link from "next/link";

import { formatNaira } from "@/lib/money/naira";
import type { MonthlySalaryState } from "@/types/pages/split-rules";

import styles from "./split-rules.module.css";

const colors = ["#33a7f5", "#1f6c8c", "#121212", "#7f4fc7", "#14787b", "#1b456f"];

export function AllocationSummary({ result, ruleCount, monthlySalary }: {
  result: SplitPreview | null;
  ruleCount: number;
  monthlySalary?: MonthlySalaryState;
}) {
  const items = result?.allocations.filter((item) => item.allocatedMinor > 0) ?? [];
  const allocatedPercentage = result ? Math.round(result.allocatedMinor / result.amountMinor * 100) : 0;

  return (
    <section className={styles.summary} aria-labelledby="allocation-heading">
      <div className={styles.summaryValues}>
        <div>
          <h2 id="allocation-heading">{monthlySalary ? "Monthly Salary Baseline" : "Sample Salary Baseline"}</h2>
          <strong>{result ? formatNaira(result.amountMinor) : "—"}</strong>
        </div>
        <dl>
          <div><dt>Total Allocated</dt><dd>{result ? formatNaira(result.allocatedMinor) : "—"}</dd></div>
          <div><dt>Salary Remaining</dt><dd>{result ? formatNaira(result.remainingMinor) : "—"}</dd></div>
        </dl>
      </div>
      <div className={styles.summaryProgress}>
        <p aria-live="polite">
          {result ? `Allocation progress: ${allocatedPercentage}% of ${monthlySalary ? "your monthly salary" : "the sample salary"}`
            : monthlySalary?.status === "loading" ? "Loading monthly salary…"
            : monthlySalary?.status === "error" ? "Could not load your monthly salary. Refresh to try again."
            : monthlySalary ? <><Link href="/dashboard?setup=1">Add your monthly salary</Link> to calculate allocations.</>
            : `${ruleCount} saved ${ruleCount === 1 ? "rule" : "rules"}`}
        </p>
        <div className={styles.allocationBar} aria-hidden="true">
          {result && items.map(({ destination, allocatedMinor }, index) => (
            <span key={`${destination.kind}-${destination.id}`}
              style={{ width: `${allocatedMinor / result.amountMinor * 100}%`, backgroundColor: colors[index % colors.length] }} />
          ))}
        </div>
        {result && (
          <ul className={styles.allocationLegend} aria-label={monthlySalary ? "Monthly allocations" : "Preview allocations"}>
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
