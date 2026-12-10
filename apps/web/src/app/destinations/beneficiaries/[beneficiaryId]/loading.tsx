"use client";

import Link from "next/link";

import { CustomerHeader } from "@/components/customer-header";
import styles from "@/features/beneficiaries/beneficiaries.module.css";
import { BeneficiaryDetailsSkeleton } from "@/features/beneficiaries/beneficiary-views";

export default function Loading() {
  return (
    <div className={styles.screen}>
      <CustomerHeader current="/destinations" />
      <main className={styles.main}>
        <header className={styles.heading} data-detail="">
          <h1>Destinations</h1>
          <nav aria-label="Breadcrumb">
            <Link href="/dashboard">Dashboard</Link><span aria-hidden="true">/</span>
            <Link href="/destinations">Destinations</Link><span aria-hidden="true">/</span>
            <Link href="/destinations/beneficiaries">Beneficiaries</Link>
          </nav>
        </header>
        <BeneficiaryDetailsSkeleton />
      </main>
    </div>
  );
}
