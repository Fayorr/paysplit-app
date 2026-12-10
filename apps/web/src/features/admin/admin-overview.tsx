"use client";

import type { AdminUser } from "@paysplit/contracts/admin";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

import { getAdminOverview } from "@/lib/api/admin";
import { formatNaira } from "@/lib/money/naira";

import { adminName, useAdmin } from "./admin-shell";
import {
  AdminHeading, AdminPanel, AdminSearch, AdminTable, MetricCards, Pagination, SalaryReceiptTable, Status, UserIdentity, UserLink,
  VerificationStatus, adminDate, countryName, ordinal, pageSize,
} from "./admin-tables";
import { AdminOverviewSkeleton } from "./admin-skeletons";
import { PaydayRunAction } from "./payday-run-action";
import { useAdminResource } from "./use-admin-resource";
import styles from "./admin.module.css";

const peopleLimit = 7;
const receiptLimit = 7;
const userFilters = ["All", "Verified", "Unverified"] as const;

function matchesUser(user: AdminUser, search: string) {
  return `${adminName(user.account)} ${user.account.email} ${countryName(user.country)}`.toLowerCase()
    .includes(search.trim().toLowerCase());
}

export function SandboxFundingAction({ user }: { user: AdminUser }) {
  const { openFunding } = useAdmin();
  if (user.verification !== "complete") {
    return <small>{user.verification === "unavailable" ? "Verification unavailable" : "Complete KYC first"}</small>;
  }

  return <button type="button" className={styles.primary} onClick={() => openFunding(user.account)}>
    {user.salaryAccount ? "Fund sandbox" : "Set up sandbox account"}
  </button>;
}

/** Manage Users, filtered by `?verification=verified|unverified`. */
export function AdminUsersPage() {
  const verification = useSearchParams().get("verification");
  const filter = verification === "verified" ? "Verified" : verification === "unverified" ? "Unverified" : "All";
  return <AdminOverviewPage key={filter} mode="users" initialFilter={filter} />;
}

export function AdminOverviewPage({ mode, initialFilter = "All" }: {
  mode: "overview" | "users"; initialFilter?: typeof userFilters[number];
}) {
  const { account, fundingRevision } = useAdmin();
  const { state } = useAdminResource(getAdminOverview, fundingRevision);
  const [userSearch, setUserSearch] = useState("");
  const [receiptSearch, setReceiptSearch] = useState("");
  const [filter, setFilter] = useState<typeof userFilters[number]>(initialFilter);
  const [userPage, setUserPage] = useState(1);
  const [showAllReceipts, setShowAllReceipts] = useState(false);
  const overviewScreen = mode === "overview";

  if (state.status === "error") return <main className={styles.main}>
    <AdminHeading title={overviewScreen ? "Overview" : "Users"} />
    <p role="alert">{state.message}</p>
  </main>;
  if (state.status !== "ready") return <AdminOverviewSkeleton mode={mode} firstName={account.firstName}
    actions={<><PaydayRunAction /><Link className={styles.primary} href="/admin/users?verification=verified">Fund Sandbox Account</Link></>} />;

  const { users, receipts, confirmedSalaryMinor } = state.data;
  const verified = users.filter((user) => user.verification === "complete").length;
  const people = users.filter((user) => matchesUser(user, userSearch) && (filter === "All" ||
    (filter === "Verified" ? user.verification === "complete" : user.verification !== "complete")));
  const payments = receipts.filter((receipt) => {
    const user = users.find(({ account }) => account.id === receipt.userId);
    return receipt.reference.toLowerCase().includes(receiptSearch.trim().toLowerCase()) ||
      (user ? matchesUser(user, receiptSearch) : false);
  });
  const currentUserPage = Math.min(userPage, Math.max(1, Math.ceil(people.length / pageSize)));
  const visibleUsers = overviewScreen ? people.slice(0, peopleLimit)
    : people.slice((currentUserPage - 1) * pageSize, currentUserPage * pageSize);
  const visibleReceipts = showAllReceipts ? payments : payments.slice(0, receiptLimit);
  const paidEmployees = new Set(receipts.map((receipt) => receipt.userId).filter(Boolean)).size;
  const metrics = [
    { label: "Total Users", value: users.length, caption: "Enrolled Employees", href: "/admin/users", cue: overviewScreen ? "Browse/view all" : undefined },
    { label: "Verified Users", value: verified, caption: `${users.length ? Math.round(100 * verified / users.length) : 0}% verification rate`, href: "/admin/users?verification=verified" },
    { label: "Pending Verification", value: users.length - verified, caption: "Pending compliance ID review", href: "/admin/users?verification=unverified" },
    ...(overviewScreen ? [{ label: "Total Salary Paid", value: formatNaira(confirmedSalaryMinor), caption: `disbursed to ${paidEmployees} ${paidEmployees === 1 ? "employee" : "employees"}`, href: "#salary-activity" }] : []),
  ];
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Africa/Lagos" }).format(new Date()));
  const todayParts = new Intl.DateTimeFormat("en-GB", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "Africa/Lagos" })
    .formatToParts(new Date());
  const part = (type: Intl.DateTimeFormatPartTypes) => todayParts.find((item) => item.type === type)?.value ?? "";
  const today = { weekday: part("weekday"), month: part("month"), day: Number(part("day")), year: part("year") };
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  return (
    <main className={styles.main}>
      {overviewScreen ? <header className={`${styles.heading} ${styles.greeting}`}>
        <div><h1>{greeting}, {account.firstName || "Admin"}!</h1><p><strong>{today.weekday},</strong> {today.month} {ordinal(today.day)}, {today.year}</p></div>
        <div className={styles.headingActions}>
          <PaydayRunAction />
          <Link className={styles.primary} href="/admin/users?verification=verified">Fund Sandbox Account</Link>
        </div>
      </header> : <AdminHeading title="Users" breadcrumbs={<span aria-current="page">Manage Users</span>} />}
      <MetricCards metrics={metrics} />
      <div className={`${styles.surface} ${overviewScreen ? styles.twoPanels : ""}`}>
        <AdminPanel title={overviewScreen ? "Recent Users" : "All Employees"}
          actions={<>
            <AdminSearch label="Search users" value={userSearch} onChange={(value) => { setUserSearch(value); setUserPage(1); }} />
            {!overviewScreen && <div className={styles.segments} role="group" aria-label="Verification filter">
              {userFilters.map((value) => <button type="button" key={value} aria-pressed={filter === value}
                onClick={() => { setFilter(value); setUserPage(1); }}>{value}</button>)}
            </div>}
          </>}
          footer={overviewScreen ? <><span>Showing {visibleUsers.length} of {people.length} users</span>
            <Link href="/admin/users">View Full List <span aria-hidden="true">›</span></Link></>
            : <Pagination page={currentUserPage} total={people.length} onChange={setUserPage} />}>
          <AdminTable columns={overviewScreen ? ["Employee", "Joined", "Verification", "Status", "Action"]
            : ["Employee", "Country", "Date Joined", "KYC Verification", "Salary Account", "Total Amount Paid", "Pay Date", "Salary Amount", "Action"]}
            empty={userSearch ? "No users match this search." : "No users to show."}
            rows={visibleUsers.map((user) => ({
              id: user.account.id,
              cells: overviewScreen ? [
                <UserIdentity user={user} />, adminDate(user.joinedAt), <VerificationStatus user={user} />,
                <Status tone={user.emailVerified ? "good" : "neutral"}>{user.emailVerified ? "Active" : "Email pending"}</Status>,
                <UserLink user={user} />,
              ] : [
                <UserIdentity user={user} />, countryName(user.country), adminDate(user.joinedAt), <VerificationStatus user={user} />,
                user.salaryAccount ? <div className={styles.tableIdentity}>
                  <span>{user.salaryAccount.bankName}</span><small>•••• {user.salaryAccount.accountLastFour}</small>
                </div> : "Pending",
                formatNaira(user.totalReceivedMinor), user.payday ? ordinal(user.payday) : "—",
                user.monthlySalaryMinor ? formatNaira(user.monthlySalaryMinor) : "—",
                <div className={styles.rowActions}>
                  <SandboxFundingAction user={user} />
                  <UserLink user={user} />
                </div>,
              ],
            }))} />
        </AdminPanel>
        {overviewScreen && <AdminPanel title="Recent Salary payment" id="salary-activity"
          actions={<AdminSearch label="Search salary receipts" value={receiptSearch} onChange={(value) => setReceiptSearch} />}
          footer={<><span>Showing {visibleReceipts.length} of {payments.length} payments</span>
            {payments.length > receiptLimit && <button type="button" className={styles.footerLink} aria-expanded={showAllReceipts}
              onClick={() => setShowAllReceipts(!showAllReceipts)}>
              {showAllReceipts ? "Show Recent Only" : "View Full Ledger"} <span aria-hidden="true">›</span>
            </button>}</>}>
          <SalaryReceiptTable receipts={visibleReceipts} users={users} />
        </AdminPanel>}
      </div>
    </main>
  );
}
