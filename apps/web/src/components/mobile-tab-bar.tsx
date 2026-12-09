"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import styles from "./mobile-tab-bar.module.css";

const tabs = [
  {
    href: "/dashboard",
    label: "Home",
    icon: <path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" />,
  },
  {
    href: "/transactions",
    label: "History",
    icon: <><circle cx="12" cy="12" r="8" fill="none" strokeWidth="2" /><path d="M12 7.5V12l3 2" fill="none" strokeWidth="2" strokeLinecap="round" /></>,
  },
  {
    href: "/destinations",
    label: "Destination",
    icon: <><rect x="3.5" y="5.5" width="17" height="13" rx="2.5" /><path d="M3.5 10h17" fill="none" stroke="#fff" strokeWidth="1.6" /></>,
  },
  {
    href: "/split-rules",
    label: "Split Rules",
    icon: <><rect x="4" y="4" width="16" height="16" rx="4" /><path d="M12 17v-4.5M12 12.5 8.5 8.5M12 12.5l3.5-4" fill="none" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" /></>,
  },
] as const;

/** The mobile design's floating bottom navigation: Home, History, Destination, Split Rules. Hidden above 650px. */
export function MobileTabBar() {
  const pathname = usePathname();
  return (
    <nav className={styles.bar} aria-label="Main sections">
      {tabs.map(({ href, label, icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link key={href} href={href} aria-current={active ? "page" : undefined}>
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="currentColor" stroke="currentColor" strokeWidth="0">
              {icon}
            </svg>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
