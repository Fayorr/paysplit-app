import type { SandboxCashFlow, SandboxFinancialSummary } from "@paysplit/contracts/monnify-sandbox";
import Image from "next/image";
import Link from "next/link";

import { Skeleton } from "@/components/skeleton";
import { formatNaira } from "@/lib/money/naira";

import styles from "./dashboard.module.css";

const monthLabel = new Intl.DateTimeFormat("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" });

function emptyMonths(now: Date): SandboxCashFlow[] {
  return Array.from({ length: 9 }, (_, index) => ({
    month: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + index - 8, 1)).toISOString().slice(0, 7),
    depositedMinor: 0,
    walletMinor: 0,
    beneficiaryMinor: 0,
  }));
}

function chartMonth(month: string) {
  return monthLabel.format(new Date(`${month}-01T00:00:00Z`));
}

function chartAmount(amount: number | undefined, loading = false, width: string | number = 120) {
  if (amount !== undefined) return formatNaira(amount);
  return loading ? <Skeleton width={width} height="0.9em" /> : "—";
}

export function CashFlowChart({ now, summary, loading = false, title = "Salary Allocation & Split Cash Flow" }: {
  /** Null until the page runs in the browser; month labels show as placeholders until then. */
  now: Date | null;
  summary?: SandboxFinancialSummary | null;
  /** Shows placeholders for amounts that are still loading. */
  loading?: boolean;
  title?: string;
}) {
  const knownMonths = summary?.months ?? (now ? emptyMonths(now) : null);
  const months = knownMonths ?? Array.from({ length: 9 }, (_, index) => ({
    month: `pending-${index}`, depositedMinor: 0, walletMinor: 0, beneficiaryMinor: 0,
  }));
  const peak = Math.max(0, ...months.map(({ walletMinor, beneficiaryMinor }) => walletMinor + beneficiaryMinor));
  const deposited = months.reduce((sum, month) => sum + month.depositedMinor, 0);
  const monthDescriptions = months
    .filter(({ depositedMinor, walletMinor, beneficiaryMinor }) => depositedMinor || walletMinor || beneficiaryMinor)
    .map(({ month, depositedMinor, walletMinor, beneficiaryMinor }) =>
      `${chartMonth(month)}: ${formatNaira(depositedMinor)} salary received, ${formatNaira(walletMinor)} to Wallets, ${formatNaira(beneficiaryMinor)} to Beneficiaries`);

  return (
    <section className={styles.cashFlow} aria-label={title}>
      <div className={styles.chartHeading}>
        <div>
          <h2>{title}</h2>
          <strong>{chartAmount(summary === undefined ? undefined : deposited, loading, 200)}</strong>
          {(summary || loading) && <p>Salary received in the displayed months</p>}
        </div>
        <div className={styles.legend}><span>Wallets</span><span>Beneficiaries</span></div>
      </div>
      <div className={styles.chart} role="img"
        aria-label={monthDescriptions.join(". ") || "No salary or split activity to display for these months."}>
        <div className={styles.chartScale} aria-hidden="true">
          <span>{peak > 0 ? formatNaira(peak) : ""}</span><span>₦0</span>
        </div>
        <div className={styles.plot} aria-hidden="true">
          {months.map(({ month, walletMinor, beneficiaryMinor }) => (
            <div className={styles.chartColumn} key={month} title={knownMonths
              ? `${chartMonth(month)} · Wallets ${formatNaira(walletMinor)} · Beneficiaries ${formatNaira(beneficiaryMinor)}` : undefined}>
              {peak > 0 && <>
                <span className={styles.walletBar} style={{ height: `${walletMinor / peak * 100}%` }} />
                <span className={styles.beneficiaryBar} style={{ height: `${beneficiaryMinor / peak * 100}%` }} />
              </>}
            </div>
          ))}
        </div>
        <div className={styles.months} aria-hidden="true">
          {months.map(({ month }) => <span key={month}>{knownMonths ? chartMonth(month) : <Skeleton width={36} height={12} />}</span>)}
        </div>
      </div>
    </section>
  );
}

export function SalaryPartition({ summary, loading = false }: { summary?: SandboxFinancialSummary | null; loading?: boolean }) {
  const wallet = summary?.walletMinor ?? 0;
  const beneficiary = summary?.beneficiaryMinor ?? 0;
  const remaining = summary?.salaryBalanceMinor ?? 0;
  const total = wallet + beneficiary + remaining;
  const walletEnd = total ? wallet / total * 100 : 0;
  const beneficiaryEnd = total ? (wallet + beneficiary) / total * 100 : 0;

  return (
    <section className={styles.partition} aria-labelledby="salary-partition">
      <div className={styles.insightHeading}>
        <h2 id="salary-partition">Salary Partition</h2>
        <Link href="/split-rules">See rules <Image src="/dashboard/arrow-blue.svg" width={18} height={18} alt="" /></Link>
      </div>
      <div className={styles.partitionBody}>
        <div className={styles.ring}>
          <div className={styles.partitionRing} aria-hidden="true"
            style={{ backgroundImage: `conic-gradient(var(--partition-blue) 0 ${walletEnd}%, #171918 ${walletEnd}% ${beneficiaryEnd}%, #e4e4e4 ${beneficiaryEnd}% 100%)` }} />
          <Image className={styles.ringInner} src="/dashboard/ring-inner.png" width={172} height={172} alt="" />
          <span>Salary Remaining<strong>{chartAmount(summary === undefined ? undefined : remaining, loading, 96)}</strong></span>
        </div>
        <div className={styles.breakdown}>
          <Link href="/destinations"><strong>{chartAmount(summary === undefined ? undefined : wallet, loading, 90)}</strong>Wallets</Link>
          <Link href="/destinations/beneficiaries"><strong>{chartAmount(summary === undefined ? undefined : beneficiary, loading, 90)}</strong>Beneficiaries</Link>
        </div>
      </div>
    </section>
  );
}
