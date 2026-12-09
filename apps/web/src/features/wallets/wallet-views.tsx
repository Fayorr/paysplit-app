import { splitRuleStatusLabels, type WalletSplitRule } from "@paysplit/contracts/split-rules";
import type { Wallet } from "@paysplit/contracts/wallets";
import Image from "next/image";
import Link from "next/link";

import { DestinationTabs } from "@/components/destination-tabs";
import { ActivityLedger } from "@/components/activity-ledger";
import { OverflowMenu } from "@/components/overflow-menu";
import { formatNaira } from "@/lib/money/naira";
import { formatAllocation } from "@/lib/money/split-allocation";

import styles from "./wallets.module.css";

const createdDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos",
});

const categoryIcon = {
  Travel: "travel",
  Emergency: "emergency",
} as const;

function WalletTarget({ amount, balance }: { amount: number; balance: number }) {
  const completion = Math.floor(Math.min(balance, amount) / amount * 100);
  return (
    <div className={styles.target}>
      <span>Target: {formatNaira(amount)}</span><strong>{completion}%</strong>
      <progress max={amount} value={Math.min(balance, amount)} aria-label="Progress towards Wallet target" />
    </div>
  );
}

function WalletCard({ wallet }: { wallet: Wallet }) {
  const balance = wallet.sandboxBalanceMinor ?? 0;
  const icon = wallet.category === "Travel" || wallet.category === "Emergency"
    ? categoryIcon[wallet.category]
    : "wallet";

  return (
    <li className={styles.card} data-accent={wallet.accent}>
      <div className={styles.cardTop}>
        <picture className={styles.cardIcon}>
          <source media="(max-width: 650px)" srcSet={`/wallets/${icon}-mobile.svg`} />
          <Image src={`/wallets/${icon}.svg`} width={37} height={37} alt="" />
        </picture>
        <div className={styles.cardName}><h3>{wallet.name}</h3><p>{wallet.category}</p></div>
        <span className={styles.balance} aria-label={`${wallet.sandboxBalanceMinor === undefined ? "Available" : "Sandbox"} balance: ${formatNaira(balance)}`}>
          {formatNaira(balance)}
        </span>
      </div>
      {wallet.targetAmountMinor !== null && <WalletTarget amount={wallet.targetAmountMinor} balance={balance} />}
      <div className={styles.cardFooter}>
        <time dateTime={wallet.createdAt}>Created: {createdDate.format(new Date(wallet.createdAt))}</time>
        <Link href={`/destinations/wallets/${wallet.id}`} aria-label={`View ${wallet.name} Wallet`}>
          View wallet <Image src="/wallets/view.svg" width={14} height={14} alt="" />
        </Link>
      </div>
    </li>
  );
}

function WalletActivity({ walletId }: { walletId?: string }) {
  return (
    <ActivityLedger title={walletId ? "Wallet Transaction History" : "All Wallet Activity"}
      description="Confirmed salary allocations and transfers will appear here."
      walletId={walletId} filters={[
        { label: "All", kind: "wallet" },
        { label: walletId ? "Allocated" : "Money in", kind: "wallet" },
        { label: walletId ? "Moved" : "Money out", kind: "none" },
      ]} />
  );
}

export function WalletCollection({ wallets, create }: { wallets: Wallet[]; create: () => void }) {
  return (
    <section className={styles.collection} aria-label="Wallets">
      <DestinationTabs current="wallets" />
      <button className={`${styles.primary} ${styles.add}`} type="button" onClick={create}>
        <picture>
          <source media="(max-width: 650px)" srcSet="/wallets/plus-mobile.svg" />
          <Image src="/wallets/plus.svg" width={16} height={16} alt="" />
        </picture>
        Create Wallet
      </button>
      {wallets.length ? (
        <ul className={styles.cards}>{wallets.map((wallet) => <WalletCard key={wallet.id} wallet={wallet} />)}</ul>
      ) : (
        <div className={styles.empty}>
          <h3>No Wallets yet</h3>
          <p>Create a Wallet for something you want to set aside money for.</p>
        </div>
      )}
      <WalletActivity />
    </section>
  );
}

export function WalletDetails({ wallet, rule, edit }: { wallet: Wallet; rule: WalletSplitRule | null; edit: () => void }) {
  const balance = wallet.sandboxBalanceMinor ?? 0;
  return (
    <section className={styles.details} aria-labelledby="wallet-heading">
      <header className={styles.detailsHeading}>
        <div className={styles.detailsIdentity}>
          <Link href="/destinations" aria-label="Back to Wallets">
            <Image src="/onboarding/previous.svg" width={18} height={18} alt="" />
          </Link>
          <div>
            <h2 id="wallet-heading">{wallet.name}</h2>
            <p>{wallet.category}</p>
          </div>
        </div>
        <button className={`${styles.secondary} ${styles.desktopAction}`} type="button" onClick={edit}>Edit Wallet</button>
        <OverflowMenu label={`${wallet.name} actions`} items={[
          { label: "Edit", onSelect: edit },
          { label: "Move", note: "Not available yet" },
          { label: "Delete", danger: true, note: "Not available yet" },
        ]} />
      </header>
      {wallet.description && <p className={styles.walletDescription}>{wallet.description}</p>}
      <div className={styles.stats}>
        {[
          { label: "Available Balance", caption: wallet.sandboxBalanceMinor === undefined ? "Available in Wallet" : "Available in sandbox Wallet", amount: balance },
          { label: "Total Allocated", caption: "Cumulative salary split", amount: balance },
          { label: "Total Moved Back", caption: "Transferred to salary balance", amount: 0 },
        ].map(({ label, caption, amount }) => (
          <section className={styles.stat} key={label}><h3>{label}</h3><p>{formatNaira(amount)}</p><small>{caption}</small></section>
        ))}
        <section className={styles.stat}>
          <h3>Goal Progress Target</h3>
          {wallet.targetAmountMinor !== null ? <WalletTarget amount={wallet.targetAmountMinor} balance={balance} /> : <p>No target set</p>}
        </section>
      </div>
      <section className={styles.linkedRule}>
        <div>
          <h3>Linked Rule</h3>
          {rule
            ? <p><strong>{rule.name}</strong> · {formatAllocation(rule.allocation)} · Priority {rule.priority} · {splitRuleStatusLabels[rule.status]}</p>
            : <p>No linked split rule.</p>}
        </div>
        <Link className={styles.secondary} href={`/split-rules/wallets/${wallet.id}`}>
          {rule ? <><span className={styles.desktopAction}>Edit Rule</span><span className={styles.mobileAction}>Reconfigure Rule</span></> : "Create Rule"}
        </Link>
      </section>
      <WalletActivity walletId={wallet.id} />
    </section>
  );
}
