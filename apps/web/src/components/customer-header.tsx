import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import { CustomerActions } from "./customer-actions";
import { MobileTabBar } from "./mobile-tab-bar";
import styles from "./customer-header.module.css";

const sections = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/transactions", label: "Transactions" },
  { href: "/destinations", label: "Destination" },
  { href: "/split-rules", label: "Split Rules" },
] as const;

export function CustomerHeader({ current, actions, tabs = true }: {
  current?: typeof sections[number]["href"];
  actions?: ReactNode;
  /** Shows the bottom tab bar on small screens. Off for focused flows such as identity verification. */
  tabs?: boolean;
}) {
  return (
    <>
      <header className={styles.header}>
        <Link href="/dashboard" className={styles.brand}>
          <Image src="/wallets/brand.svg" width={30} height={30} alt="" /> PaySplit
        </Link>
        <nav aria-label="Main">
          {sections.map(({ href, label }) => (
            <Link key={href} href={href} aria-current={current === href ? "page" : undefined}>{label}</Link>
          ))}
        </nav>
        {(actions || actions === undefined) && <div className={styles.actions}>
          {actions === undefined ? <CustomerActions /> : actions}
        </div>}
      </header>
      {tabs && <MobileTabBar />}
    </>
  );
}
