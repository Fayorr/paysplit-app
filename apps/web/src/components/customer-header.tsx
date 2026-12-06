import Image from "next/image";
import Link from "next/link";

import styles from "./customer-header.module.css";

const sections = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/destinations", label: "Destinations" },
  { href: "/split-rules", label: "Split Rules" },
] as const;

export function CustomerHeader({ current }: { current: typeof sections[number]["href"] }) {
  return (
    <header className={styles.header}>
      <Link href="/dashboard" className={styles.brand}>
        <Image src="/wallets/brand.svg" width={30} height={30} alt="" /> PaySplit
      </Link>
      <nav aria-label="Main">
        {sections.map(({ href, label }) => (
          <Link key={href} href={href} aria-current={current === href ? "page" : undefined}>{label}</Link>
        ))}
      </nav>
    </header>
  );
}
