"use client";

import type { SandboxHistoryEntry, SandboxHistoryPage, SandboxHistoryQuery, TransferStatus } from "@paysplit/contracts/monnify-sandbox";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useId, useRef, useState } from "react";

import { ApiRequestError } from "@/lib/api/client";
import { getSandboxActivity } from "@/lib/api/monnify-sandbox";
import { formatNaira } from "@/lib/money/naira";
import { activityCategory, activityCategoryLabel, activityStatus, formatActivityDate, statusLabel } from "@/lib/sandbox-activity";

import { ActivityCards, historyCard } from "./activity-cards";
import { LoadingStatus, Skeleton } from "./skeleton";
import styles from "./financial-table.module.css";

const headings = ["Reference", "Destination", "Category", "Date", "Status", "Amount"];
const skeletonWidths = [228, 96, 112, 116, 72, 64];
const skeletonRows = [0, 1, 2, 3, 4];
type Filter = { label: string; kind?: SandboxHistoryQuery["kind"] | "none" };
type ActivityResult = { key: string; page?: SandboxHistoryPage; error?: string };

export type LedgerRange = { from: string; to: string };

export function ActivityLedger({ title, description, emptyTitle = "No activity yet", searchLabel, filters, walletId, onSelect, advanced, refreshKey = 0, onRangeChange, preview }: {
  advanced?: boolean;
  /** Renders the loading state without fetching, for route loading skeletons. */
  preview?: boolean;
  refreshKey?: number;
  onRangeChange?: (range: LedgerRange) => void;
  title: string;
  description: string;
  emptyTitle?: string;
  searchLabel?: string;
  filters: readonly [Filter, ...Filter[]];
  walletId?: string;
  onSelect?: (entry: SandboxHistoryEntry) => void;
}) {
  const id = useId();
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState(filters[0]);
  const [status, setStatus] = useState<TransferStatus | "partially_completed" | "">("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [result, setResult] = useState<ActivityResult>();
  const [loadingMore, setLoadingMore] = useState(false);
  const extraRequest = useRef<AbortController | null>(null);
  const query = useDeferredValue(search.trim());
  const { kind } = filter;
  const key = JSON.stringify([walletId, kind, query, status, from, to, refreshKey]);
  const current = result?.key === key ? result : undefined;
  const page = current?.page;

  useEffect(() => {
    if (kind === "none" || preview) return;
    const request = new AbortController();
    getSandboxActivity({ walletId, kind, query, status: status || undefined, from: from || undefined, to: to || undefined }, request.signal).then(
      (page) => { if (!request.signal.aborted) setResult({ key, page }); },
      (failure: unknown) => {
        if (request.signal.aborted) return;
        if (failure instanceof ApiRequestError && failure.status === 401) router.replace("/sign-in");
        else setResult({ key, error: "Could not load activity. Refresh to try again." });
      },
    );
    return () => {
      request.abort();
      extraRequest.current?.abort();
      extraRequest.current = null;
    };
  }, [key, kind, query, router, walletId, status, from, to, preview]);

  async function loadMore() {
    if (!page?.nextCursor || kind === "none" || extraRequest.current) return;
    const request = new AbortController();
    extraRequest.current = request;
    setLoadingMore(true);
    try {
      const more = await getSandboxActivity({
        walletId, kind, query, status: status || undefined, from: from || undefined, to: to || undefined, ...page.nextCursor,
      }, request.signal);
      if (!request.signal.aborted) {
        setResult({ key, page: { entries: [...page.entries, ...more.entries], nextCursor: more.nextCursor } });
      }
    } catch (failure) {
      if (request.signal.aborted) return;
      if (failure instanceof ApiRequestError && failure.status === 401) router.replace("/sign-in");
      else setResult({ key, page, error: "Could not load more activity. Try again." });
    } finally {
      if (extraRequest.current === request) {
        extraRequest.current = null;
        setLoadingMore(false);
      }
    }
  }

  const entries = kind === "none" ? [] : page?.entries ?? [];
  const loading = !current && kind !== "none";
  const emptyMessage = search.trim() ? "No matching activity" : emptyTitle;

  return (
    <section className={styles.ledger} aria-labelledby={id}>
      <header className={styles.controls}>
        <h2 id={id}>{title}</h2>
        <div>
          <label className={styles.search}>
            <Image src="/account/search-muted.svg" width={20} height={20} alt="" />
            <input type="search" aria-label={searchLabel ?? `Search ${title.toLowerCase()}`} value={search}
              placeholder="Search" maxLength={120} onChange={(event) => {
                setSearch(event.target.value);
                setLoadingMore(false);
              }} />
          </label>
          {advanced && <>
            <select aria-label="Status" className={styles.select} value={status}
              onChange={(event) => setStatus(event.target.value as TransferStatus | "partially_completed" | "")}>
              <option value="">Any status</option>
              {Object.entries(statusLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <input type="date" aria-label="From date" className={styles.select} value={from} max={to || undefined}
              onChange={(event) => { setFrom(event.target.value); onRangeChange?.({ from: event.target.value, to }); }} />
            <input type="date" aria-label="To date" className={styles.select} value={to} min={from || undefined}
              onChange={(event) => { setTo(event.target.value); onRangeChange?.({ from, to: event.target.value }); }} />
          </>}
          <div className={styles.filters} role="group" aria-label="Activity type">
            {filters.map((option) => (
              <button type="button" key={option.label} aria-pressed={filter.label === option.label}
                onClick={() => { setFilter(option); setLoadingMore(false); }}>{option.label}</button>
            ))}
          </div>
        </div>
      </header>
      <div className={styles.tableWrap} role="region" aria-label={`${title} table`} tabIndex={0}>
        <table aria-labelledby={id}>
          <thead><tr>{headings.map((heading) => <th scope="col" key={heading}>{heading}</th>)}</tr></thead>
          <tbody>
            {entries.map((entry) => (
              <tr className={styles.entry} key={`${entry.kind}:${entry.id}`}>
                <td>
                  {onSelect ? <button type="button" className={styles.reference} onClick={() => onSelect(entry)}
                    aria-label={`View ${activityCategory[entry.kind].toLowerCase()} ${entry.id}`}>{entry.id}</button>
                    : entry.id}
                </td>
                <td>{entry.destinationName}</td>
                <td>{activityCategoryLabel(entry)}</td>
                <td><time dateTime={entry.createdAt}>{formatActivityDate(entry.createdAt)}</time></td>
                <td>{activityStatus(entry)}</td>
                <td>{formatNaira(entry.amountMinor)}</td>
              </tr>
            ))}
            {loading && skeletonRows.map((row) => (
              <tr className={styles.entry} key={`skeleton-${row}`} aria-hidden="true">
                {skeletonWidths.map((width, cell) => <td key={cell}><Skeleton width={width} height={14} /></td>)}
              </tr>
            ))}
            {entries.length === 0 && !loading && (
              <tr><td colSpan={headings.length}>
                {current?.error ? <p role="alert">{current.error}</p>
                  : <><strong>{emptyMessage}</strong><p>{description}</p></>}
              </td></tr>
            )}
          </tbody>
        </table>
      </div>
      {loading && <LoadingStatus label="Loading activity…" />}
      {loading ? <div className={styles.mobileStatus} aria-hidden="true">
        {skeletonRows.slice(0, 3).map((row) => <Skeleton key={row} block height={72} radius={16} style={{ marginBottom: 8 }} />)}
      </div>
        : current?.error && entries.length === 0 ? <p className={styles.mobileStatus} role="alert">{current.error}</p>
        : <ActivityCards cards={entries.map((entry) => historyCard(entry, onSelect))}
          empty={<><strong>{search.trim() ? "No matching activity" : emptyTitle}</strong><p>{description}</p></>} />}
      <footer className={styles.footer}>
        {loading ? <Skeleton width={110} height={14} />
          : <span>{entries.length} {entries.length === 1 ? "activity entry" : "activity entries"}{page?.nextCursor ? " shown" : ""}</span>}
        {entries.length > 0 && current?.error && <span role="alert">{current.error}</span>}
        {page?.nextCursor && <button type="button" disabled={loadingMore} onClick={() => void loadMore()}>
          {loadingMore ? "Loading…" : "Load more"}
        </button>}
      </footer>
    </section>
  );
}
