import type { Beneficiary } from "@paysplit/contracts/beneficiaries";
import { splitRuleStatusLabels, type BeneficiarySplitRule } from "@paysplit/contracts/split-rules";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import { ActivityCards } from "@/components/activity-cards";
import { DestinationTabs } from "@/components/destination-tabs";
import { EmptyActivityLedger } from "@/components/empty-activity-ledger";
import { OverflowMenu } from "@/components/overflow-menu";
import table from "@/components/financial-table.module.css";
import { formatAllocation } from "@/lib/money/split-allocation";

import styles from "./beneficiaries.module.css";

const dateFormatter = new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeZone: "Africa/Lagos" });
const displayAccount = (beneficiary: Beneficiary) => `••••••${beneficiary.accountLastFour}`;

export function BeneficiaryCollection({ beneficiaries, onAdd, onEdit, onRemove }: {
  beneficiaries: Beneficiary[];
  onAdd: () => void;
  onEdit: (beneficiary: Beneficiary) => void;
  onRemove: (beneficiary: Beneficiary) => void;
}) {
  const [search, setSearch] = useState("");
  const query = search.trim().toLocaleLowerCase("en-NG");
  const results = beneficiaries.filter(({ name, accountName, bankName, category, accountLastFour }) =>
    `${name} ${accountName} ${bankName} ${category} ${accountLastFour}`.toLocaleLowerCase("en-NG").includes(query));

  return (
    <section className={styles.panel} aria-label="Beneficiaries">
      <header className={styles.row}>
        <DestinationTabs current="beneficiaries" />
        <button className={styles.primary} type="button" onClick={onAdd}>
          <Image src="/wallets/plus.svg" width={16} height={16} alt="" /> Add Beneficiary
        </button>
      </header>
      <section className={table.ledger} aria-labelledby="beneficiary-list">
        <header className={table.controls}>
          <h2 id="beneficiary-list">All Beneficiaries</h2>
          <label className={table.search}>
            <Image src="/account/search-muted.svg" width={20} height={20} alt="" />
            <input type="search" aria-label="Search Beneficiaries" placeholder="Search" value={search}
              onChange={(event) => setSearch(event.target.value)} />
          </label>
        </header>
        <div className={`${table.tableWrap} ${styles.beneficiaryTable}`} role="region" aria-label="Beneficiary table" tabIndex={0}>
          <table>
            <thead><tr>{["Recipient / Entity", "Bank Name", "Account Number", "Category", "Next split", "Action"]
              .map((header) => <th key={header} scope="col">{header}</th>)}</tr></thead>
            <tbody>
              {results.map((beneficiary) => (
                <tr key={beneficiary.id}>
                  <th scope="row">{beneficiary.name}</th>
                  <td>{beneficiary.bankName}</td>
                  <td>{displayAccount(beneficiary)}</td>
                  <td><span className={styles.category}>{beneficiary.category}</span></td>
                  <td>—</td>
                  <td><div className={styles.rowActions}>
                    <Link href={`/destinations/beneficiaries/${beneficiary.id}`} aria-label={`View ${beneficiary.name} Beneficiary`}>
                      <Image src="/auth/eye.svg" width={24} height={24} alt="" />
                    </Link>
                    <button type="button" aria-label={`Edit ${beneficiary.name} Beneficiary`} onClick={() => onEdit(beneficiary)}>
                      <Image src="/beneficiaries/edit.svg" width={24} height={24} alt="" />
                    </button>
                    <button type="button" aria-label={`Remove ${beneficiary.name} Beneficiary`} onClick={() => onRemove(beneficiary)}>
                      <Image src="/beneficiaries/remove.svg" width={18} height={18} alt="" />
                    </button>
                  </div></td>
                </tr>
              ))}
              {results.length === 0 && <tr><td colSpan={6} className={styles.emptyRow}>
                <strong>{query ? "No Beneficiaries match your search." : "No Beneficiaries yet"}</strong>
                {!query && <p>Add a recipient and verify their bank details.</p>}
              </td></tr>}
            </tbody>
          </table>
        </div>
        <ActivityCards cards={results.map((beneficiary) => ({
          key: beneficiary.id,
          title: beneficiary.name,
          subtitle: `${beneficiary.bankName} · ${displayAccount(beneficiary)}`,
          badge: beneficiary.category,
          badgeTone: "neutral",
          href: `/destinations/beneficiaries/${beneficiary.id}`,
          label: `View ${beneficiary.name} Beneficiary`,
        }))} empty={<><strong>{query ? "No Beneficiaries match your search." : "No Saved Beneficiary Yet"}</strong>
          {!query && <p>Add a recipient and verify their bank details.</p>}</>} />
        <footer className={table.footer}>Showing {results.length} of {beneficiaries.length}</footer>
      </section>
    </section>
  );
}

export function BeneficiaryDetails({ beneficiary, rule, onEdit, onRemove }: {
  beneficiary: Beneficiary;
  rule: BeneficiarySplitRule | null;
  onEdit: () => void;
  onRemove: () => void;
}) {
  return (
    <section className={styles.panel} aria-labelledby="beneficiary-name">
      <header className={styles.row}>
        <div className={styles.detailTitle}>
          <Link href="/destinations/beneficiaries" aria-label="Back to Beneficiaries">
            <Image src="/onboarding/previous.svg" width={18} height={18} alt="" />
          </Link>
          <h2 id="beneficiary-name">{beneficiary.name}</h2>
        </div>
        <OverflowMenu label={`${beneficiary.name} actions`} items={[
          { label: "Edit", onSelect: onEdit },
          rule ? { label: "Delete", danger: true, note: "Remove the split rule first" } : { label: "Delete", danger: true, onSelect: onRemove },
        ]} />
        <div className={styles.detailActions}>
          <button className={styles.secondary} type="button" onClick={onEdit}>Edit Beneficiary</button>
          <button className={`${styles.secondary} ${styles.remove}`} type="button" onClick={onRemove}
            disabled={Boolean(rule)}>Remove Beneficiary</button>
        </div>
      </header>
      <div className={styles.detailColumns}>
        <div className={styles.detailSidebar}>
          <section className={styles.total}>
            <h3>Total Allocated</h3>
            <strong>₦0.00</strong>
            <p>Cumulative salary split</p>
          </section>
          <h3 className={styles.detailHeading}>Linked Rule</h3>
          <section className={styles.rule}>
            <p>{rule ? "Allocation Method & Value" : "No linked split rule."}</p>
            {rule && <strong>{formatAllocation(rule.allocation)} · Priority {rule.priority} · {splitRuleStatusLabels[rule.status]}</strong>}
            <Link className={styles.secondary} href={`/split-rules/beneficiaries/${beneficiary.id}`}>{rule ? "Reconfigure Rule" : "Create Rule"}</Link>
            {rule && <p>Remove the split rule before removing this Beneficiary.</p>}
          </section>
          <dl className={styles.details}>
            <div className={styles.accountNumber}><dt>Account Number</dt><dd>{displayAccount(beneficiary)}</dd></div>
            <div><dt>Account Name</dt><dd>{beneficiary.accountName}</dd></div>
            <div><dt>Bank Name</dt><dd>{beneficiary.bankName}</dd></div>
            <div><dt>Category</dt><dd>{beneficiary.category}</dd></div>
            <div><dt>Date added</dt><dd><time dateTime={beneficiary.createdAt}>{dateFormatter.format(new Date(beneficiary.createdAt))}</time></dd></div>
            {beneficiary.narration && <div><dt>Narration</dt><dd>{beneficiary.narration}</dd></div>}
          </dl>
        </div>
        <EmptyActivityLedger title="Transfer History" description="Confirmed transfers to this Beneficiary will appear here." />
      </div>
    </section>
  );
}
