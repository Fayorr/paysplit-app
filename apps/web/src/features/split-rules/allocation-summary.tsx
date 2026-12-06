import type { SplitPreview } from "@paysplit/contracts/split-rules";

import { formatNaira } from "@/lib/money/naira";

import styles from "./split-rules.module.css";

const colors = ["#33a7f5", "#1f6c8c", "#121212", "#7f4fc7", "#14787b", "#1b456f"];

export function AllocationSummary({ result, drafts }: { result: SplitPreview | null; drafts: number }) {
  const items = result?.allocations.filter((item) => item.allocatedMinor > 0) ?? [];
  const allocatedPercentage = result ? Math.round(result.allocatedMinor / result.amountMinor * 100) : 0;

  return (
    <section className={styles.summary} aria-labelledby="allocation-heading">
      <div className={styles.summaryValues}>
        <div><h2 id="allocation-heading">Sample Salary Baseline</h2><strong>{result ? formatNaira(result.amountMinor) : "—"}</strong></div>
        <dl>
          <div><dt>Total Allocated</dt><dd>{result ? formatNaira(result.allocatedMinor) : "—"}</dd></div>
          <div><dt>Salary Remaining</dt><dd>{result ? formatNaira(result.remainingMinor) : "—"}</dd></div>
        </dl>
      </div>
      <div className={styles.summaryProgress}>
        <p>{result ? `Allocation progress: ${allocatedPercentage}% of the sample salary` : `${drafts} saved ${drafts === 1 ? "draft" : "drafts"} · Preview a split to calculate allocation.`}</p>
        <div className={styles.allocationBar} aria-hidden="true">
          {result && items.map(({ destination, allocatedMinor }, index) => (
            <span key={`${destination.kind}-${destination.id}`}
              style={{ width: `${allocatedMinor / result.amountMinor * 100}%`, backgroundColor: colors[index % colors.length] }} />
          ))}
        </div>
        {result && (
          <ul className={styles.allocationLegend} aria-label="Preview allocations">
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
