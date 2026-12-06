import Image from "next/image";
import Link from "next/link";

import styles from "./dashboard.module.css";

const monthLabel = new Intl.DateTimeFormat("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" });

export function CashFlowChart({ now, title = "Salary Allocation & Split Cash Flow" }: { now: Date; title?: string }) {
  const months = Array.from({ length: 9 }, (_, index) =>
    monthLabel.format(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + index - 8, 1))));

  return (
    <section className={styles.cashFlow} aria-label={title}>
      <div className={styles.chartHeading}>
        <div><h2>{title}</h2><strong>₦0.00</strong></div>
        <div className={styles.legend}><span>Wallets</span><span>Beneficiaries</span></div>
      </div>
      <div className={styles.chart} role="img" aria-label="No confirmed salary or split activity in the displayed months.">
        <span className={styles.zeroLabel}>₦0</span>
        <div className={styles.plot} aria-hidden="true">
          {months.slice(1).map((month) => <span key={month} />)}
        </div>
        <div className={styles.months} aria-hidden="true">{months.map((month) => <span key={month}>{month}</span>)}</div>
      </div>
    </section>
  );
}

export function SalaryPartition() {
  return (
    <section className={styles.partition} aria-labelledby="salary-partition">
      <div className={styles.insightHeading}>
        <h2 id="salary-partition">Salary Partition</h2>
        <Link href="/split-rules">See rules <Image src="/dashboard/arrow-blue.svg" width={18} height={18} alt="" /></Link>
      </div>
      <div className={styles.partitionBody}>
        <div className={styles.ring}>
          <Image className={styles.ringBlue} src="/dashboard/ring-blue.svg" width={188} height={188} alt="" />
          <Image className={styles.ringGrey} src="/dashboard/ring-grey.svg" width={98.5725} height={187.852} alt="" />
          <Image className={styles.ringDark} src="/dashboard/ring-dark.svg" width={89.3708} height={103.01} alt="" />
          <Image className={styles.ringInner} src="/dashboard/ring-inner.png" width={172} height={172} alt="" />
          <span>Salary Remaining<strong>₦0.00</strong></span>
        </div>
        <div className={styles.breakdown}>
          <Link href="/destinations"><strong>₦0.00</strong>Wallets</Link>
          <Link href="/destinations/beneficiaries"><strong>₦0.00</strong>Beneficiaries</Link>
        </div>
      </div>
    </section>
  );
}
