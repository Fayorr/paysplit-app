import type { Beneficiary } from "@paysplit/contracts/beneficiaries";
import Image from "next/image";
import Link from "next/link";

import { DestinationTabs } from "@/components/destination-tabs";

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

export function BeneficiaryDetails({ beneficiary, onEdit, onRemove }: {
  beneficiary: Beneficiary;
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
          <button className={`${styles.secondary} ${styles.remove}`} type="button" onClick={onRemove}>Remove Beneficiary</button>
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
      <section className={styles.activity}>
        <h3>Transfer history</h3>
        <p>No transfers yet.</p>
      </section>
    </section>
  );
}
