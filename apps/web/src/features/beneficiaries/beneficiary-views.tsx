import type { Beneficiary } from "@paysplit/contracts/beneficiaries";
import type { BeneficiarySplitRule } from "@paysplit/contracts/split-rules";
import Image from "next/image";
import Link from "next/link";

import { DestinationTabs } from "@/components/destination-tabs";
import { formatAllocation } from "@/lib/money/split-allocation";

import styles from "./beneficiaries.module.css";

const dateFormatter = new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeZone: "Africa/Lagos" });
const displayAccount = (beneficiary: Beneficiary) => `••••••${beneficiary.accountLastFour}`;

export function BeneficiaryCollection({ beneficiaries, onAdd }: {
  beneficiaries: Beneficiary[];
  onAdd: () => void;
}) {
  return (
    <section className={styles.panel} aria-label="Beneficiaries">
      <header className={styles.row}>
        <DestinationTabs current="beneficiaries" />
        <button className={styles.primary} type="button" onClick={onAdd}>
          <Image src="/wallets/plus.svg" width={16} height={16} alt="" /> Add Beneficiary
        </button>
      </header>
      {beneficiaries.length ? (
        <ul className={styles.list}>
          {beneficiaries.map((beneficiary) => (
            <li className={styles.card} key={beneficiary.id}>
              <div className={styles.cardHeading}>
                <span className={styles.icon}><Image src="/beneficiaries/people.svg" width={24} height={24} alt="" /></span>
                <div><h2>{beneficiary.name}</h2><p>{beneficiary.category}</p></div>
              </div>
              <p>{beneficiary.bankName} · {displayAccount(beneficiary)}</p>
              <Link href={`/destinations/beneficiaries/${beneficiary.id}`} aria-label={`View ${beneficiary.name} Beneficiary`}>
                View Beneficiary <Image src="/wallets/view.svg" width={14} height={14} alt="" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className={styles.empty}>
          <h2>No Beneficiaries yet</h2>
          <p>Add a recipient and verify their bank details.</p>
        </div>
      )}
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
        <div className={styles.cardHeading}>
          <span className={styles.icon}><Image src="/beneficiaries/people.svg" width={24} height={24} alt="" /></span>
          <div><h2 id="beneficiary-name">{beneficiary.name}</h2><p>{beneficiary.category}</p></div>
        </div>
        <div className={styles.detailActions}>
          <button className={styles.secondary} type="button" onClick={onEdit}>Edit Beneficiary</button>
          <button className={`${styles.secondary} ${styles.remove}`} type="button" onClick={onRemove}
            disabled={Boolean(rule)}>Remove Beneficiary</button>
        </div>
      </header>
      <dl className={styles.details}>
        <div><dt>Bank</dt><dd>{beneficiary.bankName}</dd></div>
        <div><dt>Account number</dt><dd>{displayAccount(beneficiary)}</dd></div>
        <div><dt>Account name</dt><dd>{beneficiary.accountName}</dd></div>
        <div><dt>Date added</dt><dd><time dateTime={beneficiary.createdAt}>
          {dateFormatter.format(new Date(beneficiary.createdAt))}
        </time></dd></div>
        {beneficiary.narration && <div><dt>Payment narration</dt><dd>{beneficiary.narration}</dd></div>}
      </dl>
      <section className={`${styles.activity} ${styles.linkedRule}`}>
        <div>
          <h3>Linked Rule</h3>
          {rule ? (
            <>
              <p><strong>{rule.name}</strong> · {formatAllocation(rule.allocation)} · Priority {rule.priority} · Draft</p>
              <p>Remove the draft before removing this Beneficiary.</p>
            </>
          ) : <p>No linked split rule.</p>}
        </div>
        <Link className={styles.secondary} href={`/split-rules/beneficiaries/${beneficiary.id}`}>{rule ? "Edit Rule" : "Create Rule"}</Link>
      </section>
      <section className={styles.activity}>
        <h3>Transfer history</h3>
        <p>No transfers yet.</p>
      </section>
    </section>
  );
}
