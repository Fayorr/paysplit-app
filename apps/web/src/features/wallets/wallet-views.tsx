import { splitRuleStatusLabels, type WalletSplitRule } from "@paysplit/contracts/split-rules";
import type { Wallet } from "@paysplit/contracts/wallets";
import Image from "next/image";
import Link from "next/link";

import { DestinationTabs } from "@/components/destination-tabs";
import { LoadingStatus, Skeleton } from "@/components/skeleton";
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

function WalletActivity({ walletId, preview }: { walletId?: string; preview?: boolean }) {
  return (
    <ActivityLedger preview={preview} title={walletId || preview ? "Wallet Transaction History" : "All Wallet Activity"}
      description="Confirmed salary allocations and transfers will appear here."
      walletId={walletId} filters={[
        { label: "All", kind: "wallet" },
        { label: walletId || preview ? "Allocated" : "Money in", kind: "wallet" },
        { label: walletId || preview ? "Moved" : "Money out", kind: "none" },
      ]} />
  );
}

function WalletCardSkeleton() {
  return (
    <li className={styles.card} data-skeleton="" aria-hidden="true">
      <div className={styles.cardTop}>
        <Skeleton width={53} height={53} radius={8} />
        <div className={styles.cardName}><h3><Skeleton width={110} height={14} /></h3><p><Skeleton width={70} height={12} /></p></div>
        <Skeleton width={110} height={26} />
      </div>
      <div className={styles.target}>
        <Skeleton width={120} height={12} /><Skeleton width={28} height={12} />
        <Skeleton block height={24} radius={8} style={{ gridColumn: "1 / -1" }} />
      </div>
      <div className={styles.cardFooter}><Skeleton width={120} height={12} /><Skeleton width={80} height={12} /></div>
    </li>
  );
}

/** `wallets` is null while the Wallets load: the tabs, actions and activity render at once around placeholder cards. */
export function WalletCollection({ wallets, create }: { wallets: Wallet[] | null; create: () => void }) {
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
      {!wallets ? <>
        <LoadingStatus label="Loading Wallets…" />
        <ul className={styles.cards}><WalletCardSkeleton /><WalletCardSkeleton /></ul>
      </> : wallets.length ? (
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

/** Without a `walletId` (a route loading skeleton) the activity table is a placeholder too. */
export function WalletDetailsSkeleton({ walletId }: { walletId?: string }) {
  return (
    <section className={styles.details} aria-label="Wallet details">
      <LoadingStatus label="Loading Wallet…" />
      <header className={styles.detailsHeading}>
        <div className={styles.detailsIdentity}>
          <Link href="/destinations" aria-label="Back to Wallets">
            <Image src="/onboarding/previous.svg" width={18} height={18} alt="" />
          </Link>
          <div aria-hidden="true">
            <h2><Skeleton width={160} height="0.9em" /></h2>
            <p><Skeleton width={80} height={12} /></p>
          </div>
        </div>
        <Skeleton className={styles.desktopAction} width={120} height={44} radius={12} />
      </header>
      <div className={styles.stats} aria-hidden="true">
        {["Available Balance", "Total Allocated", "Total Moved Back", "Goal Progress Target"].map((label) => (
          <section className={styles.stat} key={label}><h3>{label}</h3><p><Skeleton width={120} height="0.9em" /></p>
            <small><Skeleton width={140} height={12} /></small></section>
        ))}
      </div>
      <section className={styles.linkedRule} aria-hidden="true">
        <div><h3>Linked Rule</h3><p><Skeleton width={260} height={14} /></p></div>
        <Skeleton width={110} height={44} radius={12} />
      </section>
      <WalletActivity walletId={walletId} preview={!walletId} />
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
