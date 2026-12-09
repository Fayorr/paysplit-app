import type { SandboxHistoryEntry } from "@paysplit/contracts/monnify-sandbox";
import Link from "next/link";
import type { ReactNode } from "react";

import { formatNaira } from "@/lib/money/naira";
import { activityCategoryLabel, activityStatus } from "@/lib/sandbox-activity";

import styles from "./activity-cards.module.css";

const monthName = new Intl.DateTimeFormat("en-NG", { month: "long", year: "numeric", timeZone: "Africa/Lagos" });
const shortDate = new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeZone: "Africa/Lagos" });

export type ActivityCard = {
  key: string;
  title: string;
  subtitle?: string;
  /** Groups the card under its month heading. Leave out for an ungrouped list. */
  date?: string;
  value?: ReactNode;
  valueTone?: "out" | "in" | "accent";
  badge?: string;
  badgeTone?: "success" | "warning" | "danger" | "neutral";
  icon?: "salary" | "wallet" | "beneficiary" | "split";
  href?: string;
  onSelect?: () => void;
  label?: string;
};

/** The mobile design's list: cards grouped under month headings. Shown at 650px and below, in place of tables. */
export function ActivityCards({ cards, empty, className }: { cards: ActivityCard[]; empty?: ReactNode; className?: string }) {
  if (cards.length === 0) {
    return <div className={`${styles.empty} ${className ?? ""}`}>
      <svg viewBox="0 0 64 40" width="64" height="40" aria-hidden="true">
        <circle cx="30" cy="6" r="3" fill="#2b2b2b" /><rect x="34" y="3" width="26" height="6" rx="2" fill="#ececec" />
        <rect x="2" y="15" width="40" height="10" rx="2" fill="#fff" stroke="#2b2b2b" /><path d="M8 20h18M8 22h12" stroke="#2b2b2b" />
        <circle cx="30" cy="34" r="3" fill="#2b2b2b" /><rect x="34" y="31" width="26" height="6" rx="2" fill="#ececec" />
      </svg>
      {empty}
    </div>;
  }

  const groups: { heading?: string; cards: ActivityCard[] }[] = [];
  for (const card of cards) {
    const heading = card.date ? monthName.format(new Date(card.date)) : undefined;
    const last = groups.at(-1);
    if (last && last.heading === heading) last.cards.push(card);
    else groups.push({ heading, cards: [card] });
  }

  return (
    <div className={`${styles.list} ${className ?? ""}`}>
      {groups.map(({ heading, cards: items }, index) => (
        <section key={`${heading ?? "all"}-${index}`} aria-label={heading}>
          {heading && <h3 className={styles.month}>{heading}</h3>}
          <ul>
            {items.map((card) => <li key={card.key}><Card card={card} /></li>)}
          </ul>
        </section>
      ))}
    </div>
  );
}

function Card({ card }: { card: ActivityCard }) {
  const body = (
    <>
      {card.icon && <span className={styles.icon} data-icon={card.icon} aria-hidden="true">{glyphs[card.icon]}</span>}
      <span className={styles.text}>
        <strong>{card.title}</strong>
        {card.subtitle && <small>{card.subtitle}</small>}
      </span>
      <span className={styles.side}>
        {card.value !== undefined && <strong data-tone={card.valueTone}>{card.value}</strong>}
        {card.badge && <small className={styles.badge} data-tone={card.badgeTone ?? "success"}>{card.badge}</small>}
      </span>
    </>
  );
  if (card.href) return <Link className={styles.card} href={card.href} aria-label={card.label}>{body}</Link>;
  if (card.onSelect) return <button type="button" className={styles.card} onClick={card.onSelect} aria-label={card.label}>{body}</button>;
  return <div className={styles.card}>{body}</div>;
}

const glyphs = {
  salary: <svg viewBox="0 0 20 20" width="14" height="14"><path d="M10 15V5M5.5 9.5 10 5l4.5 4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>,
  wallet: <svg viewBox="0 0 20 20" width="14" height="14"><circle cx="10" cy="10" r="6" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="10" cy="10" r="2" fill="currentColor" /></svg>,
  beneficiary: <svg viewBox="0 0 20 20" width="14" height="14"><path d="m3.5 9.5 13-6-6 13-1.6-5.4z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>,
  split: <svg viewBox="0 0 20 20" width="14" height="14"><path d="M10 17v-6M10 11 5 5M10 11l5-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>,
};

function statusTone(status: string): ActivityCard["badgeTone"] {
  if (["Failed"].includes(status)) return "danger";
  if (["Pending", "Processing", "Retrying", "Partially completed"].includes(status)) return "warning";
  if (status === "Returned to salary") return "neutral";
  return "success";
}

/** Maps a ledger entry to a card: salary is money in, allocations and transfers are money out. */
export function historyCard(entry: SandboxHistoryEntry, onSelect?: (entry: SandboxHistoryEntry) => void): ActivityCard {
  const status = activityStatus(entry);
  const incoming = entry.kind === "deposit";
  const icon = entry.kind === "deposit" ? "salary" : entry.kind;
  return {
    key: `${entry.kind}:${entry.id}`,
    title: entry.destinationName,
    subtitle: `${activityCategoryLabel(entry)} · ${shortDate.format(new Date(entry.createdAt))}`,
    date: entry.createdAt,
    value: `${incoming ? "+" : entry.kind === "split" ? "" : "-"}${formatNaira(entry.amountMinor)}`,
    valueTone: incoming ? "in" : entry.kind === "beneficiary" ? "out" : undefined,
    badge: status,
    badgeTone: statusTone(status),
    icon,
    onSelect: onSelect && (() => onSelect(entry)),
    label: onSelect ? `View ${activityCategoryLabel(entry).toLowerCase()} to ${entry.destinationName}` : undefined,
  };
}
