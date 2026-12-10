"use client";

import type { AdminUserDetails } from "@paysplit/contracts/admin";
import { splitRuleStatusLabels } from "@paysplit/contracts/split-rules";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useState } from "react";

import { getAdminUser } from "@/lib/api/admin";
import { formatNaira } from "@/lib/money/naira";
import { formatAllocation } from "@/lib/money/split-allocation";

import { SandboxFundingAction } from "./admin-overview";
import { AdminAvatar, adminName, useAdmin } from "./admin-shell";
import { AdminHeading, AdminPanel, AdminSearch, AdminTable, MetricCards, SalaryReceiptTable, Status, VerificationStatus, adminDate, countryName, ordinal } from "./admin-tables";
import { AdminUserSkeleton } from "./admin-skeletons";
import { useAdminResource } from "./use-admin-resource";
import styles from "./admin.module.css";

const tabs = ["Transactions", "Split", "Wallets", "Beneficiary", "Profile & Verification"] as const;

function FinancialActivity({ details }: { details: AdminUserDetails }) {
  const { receipts, user, sandbox } = details;
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  return <div className={sandbox ? styles.twoPanels : undefined}>
    <AdminPanel title="Financial Activity" actions={<AdminSearch label="Search salary receipts" value={search} onChange={setSearch} />}>
      <SalaryReceiptTable receipts={receipts.filter(({ reference }) => reference.toLowerCase().includes(query))} users={[user]} />
    </AdminPanel>
    {sandbox && <AdminPanel title="Sandbox Activity" footer={<span>Available sandbox balance {formatNaira(sandbox.balanceMinor)}</span>}>
      <AdminTable columns={["Movement", "Date", "Amount"]} empty="No simulated deposits or disbursements yet."
        rows={sandbox.activity.map((movement) => {
          const credit = movement.kind === "simulated_deposit";
          return {
            id: movement.id,
            cells: [
              credit ? "Simulated deposit" : movement.kind === "simulated_wallet_allocation"
                ? `Simulated Wallet allocation · ${movement.walletName ?? "Wallet"}`
                : `Simulated disbursement · ${movement.beneficiaryName ?? "Beneficiary"}`,
              adminDate(movement.createdAt),
              <strong className={credit ? styles.credit : styles.debit}>{credit ? "+" : "−"}{formatNaira(movement.amountMinor)}</strong>,
            ],
          };
        })} />
    </AdminPanel>}
  </div>;
}

function UserRules({ details }: { details: AdminUserDetails }) {
  const [search, setSearch] = useState("");
  const destinations = new Map([...details.wallets, ...details.beneficiaries].map(({ id, name }) => [id, name]));
  const query = search.trim().toLowerCase();
  const entries = details.rules.map((rule) => {
    const id = "walletId" in rule ? rule.walletId : rule.beneficiaryId;
    return { id, rule, destination: destinations.get(id) ?? "Unavailable" };
  }).filter(({ rule, destination }) => `${rule.name} ${destination}`.toLowerCase().includes(query));
  return <AdminPanel title="All Split Rules" actions={<AdminSearch label="Search split rules" value={search} onChange={setSearch} />}
    footer={<span>{entries.length} saved rules</span>}>
    <AdminTable columns={["Rule Name", "Destination", "Method", "Priority", "Date Created", "Status"]} empty="No split rules to show."
      rows={entries.map(({ id, rule, destination }) => ({
        id, cells: [rule.name, destination, formatAllocation(rule.allocation), rule.priority, adminDate(rule.createdAt), <Status tone={rule.status === "active" ? "good" : "neutral"}>{splitRuleStatusLabels[rule.status]}</Status>],
      }))} />
  </AdminPanel>;
}

function UserWallets({ details }: { details: AdminUserDetails }) {
  return <div className={styles.walletSection}>
    {details.wallets.length > 0 && <div className={styles.walletGrid}>
      {details.wallets.map((wallet) => <article key={wallet.id} className={styles.wallet} data-accent={wallet.accent}>
        <header>
          <span className={styles.walletIcon}><Image src="/wallets/wallet.svg" width={37} height={37} alt="" /></span>
          <div><h3>{wallet.name}</h3><small>{wallet.category}</small></div>
        </header>
        {wallet.targetAmountMinor !== null && <p>Target <strong>{formatNaira(wallet.targetAmountMinor)}</strong></p>}
        {wallet.description && <p>{wallet.description}</p>}
        <footer>Created {adminDate(wallet.createdAt)}</footer>
      </article>)}
    </div>}
    <AdminPanel title="All Wallet Activity">
      <AdminTable columns={["Reference", "Destination", "Date", "Status", "Amount"]}
        rows={[]} empty={details.wallets.length ? "No confirmed wallet allocations yet." : "This user has no wallets yet."} />
    </AdminPanel>
  </div>;
}

function UserBeneficiaries({ details }: { details: AdminUserDetails }) {
  const [search, setSearch] = useState("");
  const rows = details.beneficiaries.filter((beneficiary) =>
    `${beneficiary.name} ${beneficiary.bankName} ${beneficiary.accountLastFour}`.toLowerCase().includes(search.trim().toLowerCase()));
  return <AdminPanel title="All Beneficiaries" actions={<AdminSearch label="Search beneficiaries" value={search} onChange={setSearch} />}
    footer={<span>Showing {rows.length} of {details.beneficiaries.length} beneficiaries</span>}>
    <AdminTable columns={["Recipient / Entity", "Bank Name", "Account Number", "Category", "Date Added"]}
      empty="No beneficiaries to show." rows={rows.map((entry) => ({
        id: entry.id,
        cells: [entry.name, entry.bankName, `•••• ${entry.accountLastFour}`, <Status>{entry.category}</Status>, adminDate(entry.createdAt)],
      }))} />
  </AdminPanel>;
}

function UserVerification({ details }: { details: AdminUserDetails }) {
  const { user, phoneLastFour } = details;
  const completed = user.verification === "complete";
  const identity = completed || (user.country === "NG" && user.verification === "in_progress");
  return <div className={styles.profilePanels}>
    <AdminPanel title="Account Details">
      <dl className={styles.readout}>
        <div><dt>Salary account</dt><dd>{user.salaryAccount ? `•••• ${user.salaryAccount.accountLastFour}` : "Pending"}</dd></div>
        <div><dt>Bank name</dt><dd>{user.salaryAccount?.bankName ?? "—"}</dd></div>
        <div><dt>Monthly salary</dt><dd>{user.monthlySalaryMinor ? formatNaira(user.monthlySalaryMinor) : "—"}</dd></div>
        <div><dt>Phone number</dt><dd>{phoneLastFour ? `•••• ${phoneLastFour}` : "—"}</dd></div>
      </dl>
    </AdminPanel>
    <AdminPanel title="KYC Verification Checklist">
      <ul className={styles.checklist}>
        <li><span>Email confirmation</span><Status tone={user.emailVerified ? "good" : "pending"}>{user.emailVerified ? "Confirmed" : "Pending"}</Status></li>
        <li><span>{user.country === "NG" ? "BVN or NIN" : "Government-issued ID"}</span>
          <Status tone={identity ? "good" : "pending"}>{identity ? "Sandbox passed" : "Pending"}</Status></li>
        <li><span>Biometric liveness</span>
          <Status tone={completed ? "good" : "pending"}>{completed ? "Sandbox passed" : "Pending"}</Status></li>
      </ul>
    </AdminPanel>
  </div>;
}

export function AdminUserPage({ id }: { id: string }) {
  const { fundingRevision } = useAdmin();
  const load = useCallback((signal: AbortSignal) => getAdminUser(id, signal), [id]);
  const { state } = useAdminResource(load, fundingRevision);
  const [tab, setTab] = useState<typeof tabs[number]>("Transactions");

  if (state.status === "error") return <main className={styles.main}>
    <AdminHeading title="Users" breadcrumbs={<Link href="/admin/users">Manage Users</Link>} />
    <p role="alert">{state.message}</p>
  </main>;
  if (state.status !== "ready") return <AdminUserSkeleton />;

  const details = state.data;
  const { user } = details;
  const name = adminName(user.account);
  return <main className={styles.main}>
    <AdminHeading title="Users" breadcrumbs={<><Link href="/admin/users">Manage Users</Link><span aria-hidden="true">/</span>
      <span aria-current="page">{name}</span></>}
      action={<SandboxFundingAction user={user} />} />
    <section className={styles.userBanner} aria-label="User profile">
      <AdminAvatar name={name} />
      <div>
        <div className={styles.rowActions}><h2>{name}</h2><VerificationStatus user={user} /></div>
        <div className={styles.bannerDetails}><span>{user.account.email}</span><span>Country: {countryName(user.country)}</span>
          <span>Joined: {adminDate(user.joinedAt)}</span></div>
      </div>
    </section>
    <MetricCards metrics={[
      { label: "Active Wallets", value: details.wallets.length },
      { label: "Saved Beneficiaries", value: details.beneficiaries.length },
      { label: "Active Split Rules", value: details.rules.filter((rule) => rule.status === "active").length },
      { label: "Expected Salary Date", value: user.payday ? `${ordinal(user.payday)} of month` : "Not set" },
    ]} />
    <div className={`${styles.segments} ${styles.detailTabs}`} role="group" aria-label="User details">
      {tabs.map((value) => <button type="button" aria-pressed={tab === value} key={value} onClick={() => setTab(value)}>{value}</button>)}
    </div>
    <div className={styles.surface}>
      {tab === "Transactions" && <FinancialActivity details={details} />}
      {tab === "Split" && <UserRules details={details} />}
      {tab === "Wallets" && <UserWallets details={details} />}
      {tab === "Beneficiary" && <UserBeneficiaries details={details} />}
      {tab === "Profile & Verification" && <UserVerification details={details} />}
    </div>
  </main>;
}
