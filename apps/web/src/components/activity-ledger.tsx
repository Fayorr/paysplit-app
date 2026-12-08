"use client";

import type { SandboxHistoryEntry, SandboxHistoryPage, SandboxHistoryQuery } from "@paysplit/contracts/monnify-sandbox";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useId, useRef, useState } from "react";

import { ApiRequestError } from "@/lib/api/client";
import { getSandboxActivity } from "@/lib/api/monnify-sandbox";
import { formatNaira } from "@/lib/money/naira";
import { activityCategory, activityStatus, formatActivityDate } from "@/lib/sandbox-activity";

import styles from "./financial-table.module.css";

const headings = ["Reference", "Destination", "Category", "Date", "Status", "Amount"];
type Filter = { label: string; kind?: SandboxHistoryQuery["kind"] | "none" };
type ActivityResult = { key: string; page?: SandboxHistoryPage; error?: string };

export function ActivityLedger({ title, description, emptyTitle = "No activity yet", searchLabel, filters, walletId, onSelect }: {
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
  const [result, setResult] = useState<ActivityResult>();
  const [loadingMore, setLoadingMore] = useState(false);
  const extraRequest = useRef<AbortController | null>(null);
  const query = useDeferredValue(search.trim());
  const { kind } = filter;
  const key = JSON.stringify([walletId, kind, query]);
  const current = result?.key === key ? result : undefined;
  const page = current?.page;

  useEffect(() => {
    if (kind === "none") return;
    const request = new AbortController();
    getSandboxActivity({ walletId, kind, query }, request.signal).then(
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
  }, [key, kind, query, router, walletId]);

  async function loadMore() {
    if (!page?.nextCursor || kind === "none" || extraRequest.current) return;
    const request = new AbortController();
    extraRequest.current = request;
    setLoadingMore(true);
    try {
      const more = await getSandboxActivity({ walletId, kind, query, ...page.nextCursor }, request.signal);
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
                <td>{activityCategory[entry.kind]}</td>
                <td><time dateTime={entry.createdAt}>{formatActivityDate(entry.createdAt)}</time></td>
                <td>{activityStatus(entry)}</td>
                <td>{formatNaira(entry.amountMinor)}</td>
              </tr>
            ))}
            {entries.length === 0 && (
              <tr><td colSpan={headings.length}>
                {loading ? <p role="status">Loading activity…</p> : current?.error ? <p role="alert">{current.error}</p>
                  : <><strong>{emptyMessage}</strong><p>{description}</p></>}
              </td></tr>
            )}
          </tbody>
        </table>
      </div>
      <footer className={styles.footer}>
        <span>{entries.length} {entries.length === 1 ? "activity entry" : "activity entries"}{page?.nextCursor ? " shown" : ""}</span>
        {entries.length > 0 && current?.error && <span role="alert">{current.error}</span>}
        {page?.nextCursor && <button type="button" disabled={loadingMore} onClick={() => void loadMore()}>
          {loadingMore ? "Loading…" : "Load more"}
        </button>}
      </footer>
    </section>
  );
}
