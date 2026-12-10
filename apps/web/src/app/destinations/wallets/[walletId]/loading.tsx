"use client";

import Link from "next/link";

import { CustomerHeader } from "@/components/customer-header";
import { WalletDetailsSkeleton } from "@/features/wallets/wallet-views";
import styles from "@/features/wallets/wallets.module.css";

export default function Loading() {
  return (
    <div className={styles.screen}>
      <CustomerHeader current="/destinations" />
      <main className={styles.main}>
        <div className={styles.titleBar} data-detail="">
          <h1>Destinations</h1>
          <nav aria-label="Breadcrumb">
            <Link href="/dashboard">Dashboard</Link><span aria-hidden="true">/</span>
            <Link href="/destinations">Destinations</Link>
          </nav>
        </div>
        <div className={styles.notice} role="status" />
        <WalletDetailsSkeleton />
      </main>
    </div>
  );
}
