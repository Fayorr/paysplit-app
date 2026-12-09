"use client";

import Image from "next/image";
import { useId, useState } from "react";

import { ActivityCards } from "./activity-cards";
import styles from "./financial-table.module.css";

const columns = ["Reference", "Destination", "Category", "Date", "Status", "Amount"];

export function EmptyActivityLedger({ title, description, filters }: {
  title: string;
  description: string;
  filters?: readonly string[];
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState(filters?.[0]);

  return (
    <section className={styles.ledger} aria-labelledby={id}>
      <header className={styles.controls}>
        <h2 id={id}>{title}</h2>
        {filters && (
          <div>
            <label className={styles.search}>
              <Image src="/account/search-muted.svg" width={20} height={20} alt="" />
              <input type="search" aria-label={`Search ${title.toLowerCase()}`} value={query}
                placeholder="Search" onChange={(event) => setQuery(event.target.value)} />
            </label>
            <div className={styles.filters} role="group" aria-label="Activity type">
              {filters.map((label) => (
                <button type="button" key={label} aria-pressed={filter === label} onClick={() => setFilter(label)}>{label}</button>
              ))}
            </div>
          </div>
        )}
      </header>
      <div className={styles.tableWrap} role="region" aria-label={`${title} table`} tabIndex={0}>
        <table aria-labelledby={id}>
          <thead><tr>{columns.map((name) => <th scope="col" key={name}>{name}</th>)}</tr></thead>
          <tbody><tr><td colSpan={columns.length}>
            <strong>{query.trim() ? "No matching activity" : "No activity yet"}</strong><p>{description}</p>
          </td></tr></tbody>
        </table>
      </div>
      <ActivityCards cards={[]} empty={<><strong>{query.trim() ? "No matching activity" : "No activity yet"}</strong><p>{description}</p></>} />
      <footer className={styles.footer}>0 activity entries</footer>
    </section>
  );
}
