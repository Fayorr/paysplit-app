import Link from "next/link";

import styles from "./destination-tabs.module.css";

export function DestinationTabs({ current }: { current: "wallets" | "beneficiaries" }) {
  return (
    <nav className={styles.tabs} aria-label="Destination type">
      <Link href="/destinations" aria-current={current === "wallets" ? "page" : undefined}>Wallets</Link>
      <Link href="/destinations/beneficiaries" aria-current={current === "beneficiaries" ? "page" : undefined}>Beneficiaries</Link>
    </nav>
  );
}
