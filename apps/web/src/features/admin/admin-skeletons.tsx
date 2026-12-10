import Link from "next/link";
import type { ReactNode } from "react";

import { LoadingStatus, Skeleton } from "@/components/skeleton";

import { AdminHeading, AdminPanel, AdminTable, MetricCards, adminDate } from "./admin-tables";
import styles from "./admin.module.css";

const overviewUserColumns = ["Employee", "Joined", "Verification", "Status", "Action"];
const allUserColumns = ["Employee", "Country", "Date Joined", "KYC Verification", "Salary Account", "Total Amount Paid",
  "Pay Date", "Salary Amount", "Action"];
const userTabs = ["Transactions", "Split", "Wallets", "Beneficiary", "Profile & Verification"];
const receiptColumns = ["Employee", "Pay ID", "Source", "Status", "Amount", "Action"];


function lagosGreeting() {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Africa/Lagos" }).format(new Date()));
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

/** Table rows that hold the height of real rows (a name over an email address) while data streams in. */
export function SkeletonTable({ columns, rows = 4 }: { columns: string[]; rows?: number }) {
  return <AdminTable columns={columns} empty="" rows={Array.from({ length: rows }, (_, row) => ({
    id: `skeleton-${row}`,
    cells: columns.map((column, cell) => cell === 0
      ? <span className={styles.tableIdentity}><Skeleton width={110} height={14} /><Skeleton width={140} height={12} /></span>
      : column === "Action" ? <Skeleton width={18} height={18} radius={6} />
      : <Skeleton width={column === "Verification" || column === "KYC Verification" ? 104 : 72} height={14} />),
  }))} />;
}

function SkeletonFooter() {
  return <Skeleton width={140} height={14} />;
}

function SkeletonSearch() {
  return <Skeleton width={160} height={40} radius={12} />;
}

function metricSkeletons(labels: string[]) {
  return labels.map((label) => ({ label, value: <Skeleton width="45%" height="1em" />, caption: undefined }));
}

export function AdminOverviewSkeleton({ mode, firstName, actions }: {
  mode: "overview" | "users";
  /** Known once the admin session has loaded. */
  firstName?: string;
  actions?: ReactNode;
}) {
  const overviewScreen = mode === "overview";
  return <main className={styles.main}>
    <LoadingStatus label="Loading admin dashboard…" />
    {overviewScreen ? <header className={`${styles.heading} ${styles.greeting}`}>
      <div>
        {/* The shell renders this before the admin session loads, including when prerendered, so the
            time-dependent greeting only appears once the name is known in the browser. */}
        <h1>{firstName === undefined ? <Skeleton width={340} height="0.9em" /> : `${lagosGreeting()}, ${firstName || "Admin"}!`}</h1>
        <p>{firstName === undefined ? <Skeleton width={96} height={16} /> : adminDate(new Date().toISOString())}</p>
      </div>
      <div className={styles.headingActions}>
        {actions ?? <><Skeleton width={130} height={40} radius={12} /><Skeleton width={180} height={40} radius={12} /></>}
      </div>
    </header> : <AdminHeading title="Users" breadcrumbs={<span aria-current="page">Manage Users</span>} />}
    <MetricCards metrics={metricSkeletons(overviewScreen
      ? ["Total Users", "Verified Users", "Pending Verification", "Total Salary Paid"]
      : ["Total Users", "Verified Users", "Pending Verification"])} />
    <div className={`${styles.surface} ${overviewScreen ? styles.twoPanels : ""}`}>
      <AdminPanel title={overviewScreen ? "Recent Users" : "All Employees"} actions={<SkeletonSearch />} footer={<SkeletonFooter />}>
        <SkeletonTable columns={overviewScreen ? overviewUserColumns : allUserColumns} rows={overviewScreen ? 3 : 6} />
      </AdminPanel>
      {overviewScreen && <AdminPanel title="Recent Salary Payments" actions={<SkeletonSearch />} footer={<SkeletonFooter />}>
        <SkeletonTable columns={receiptColumns} rows={3} />
      </AdminPanel>}
    </div>
  </main>;
}

export function AdminUserSkeleton() {
  return <main className={styles.main}>
    <LoadingStatus label="Loading user details…" />
    <AdminHeading title="Users" breadcrumbs={<><Link href="/admin/users">Manage Users</Link><span aria-hidden="true">/</span>
      <Skeleton width={100} height={14} /></>} action={<Skeleton width={150} height={40} radius={12} />} />
    <section className={styles.userBanner} aria-hidden="true">
      <span className={styles.avatar} />
      <div>
        <div className={styles.rowActions}><h2><Skeleton width={180} height="0.9em" /></h2></div>
        <div className={styles.bannerDetails}><Skeleton width={160} height={14} /><Skeleton width={120} height={14} />
          <Skeleton width={130} height={14} /></div>
      </div>
    </section>
    <MetricCards metrics={metricSkeletons(["Active Wallets", "Saved Beneficiaries", "Active Split Rules", "Expected Salary Date"])} />
    <div className={`${styles.segments} ${styles.detailTabs}`} aria-hidden="true">
      {userTabs.map((tab, index) => <button type="button" key={tab} aria-pressed={index === 0} disabled>{tab}</button>)}
    </div>
    <div className={styles.surface}>
      <AdminPanel title="Financial Activity" actions={<SkeletonSearch />}>
        <SkeletonTable columns={receiptColumns} rows={2} />
      </AdminPanel>
    </div>
  </main>;
}

export function AdminSettingsSkeleton() {
  return <main className={styles.main}>
    <LoadingStatus label="Loading settings…" />
    <AdminHeading title="Settings" breadcrumbs={<span aria-current="page">Settings</span>} />
    <div className={styles.surface}><Skeleton block height={360} radius={20} /></div>
  </main>;
}

/** The page placeholder for an admin route, shown while the admin session or the page's data loads. */
export function AdminPageSkeleton({ pathname }: { pathname: string }) {
  if (pathname === "/admin") return <AdminOverviewSkeleton mode="overview" />;
  if (pathname === "/admin/users") return <AdminOverviewSkeleton mode="users" />;
  if (pathname.startsWith("/admin/users/")) return <AdminUserSkeleton />;
  return <AdminSettingsSkeleton />;
}
