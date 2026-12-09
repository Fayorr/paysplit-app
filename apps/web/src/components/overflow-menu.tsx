"use client";

import { useRef } from "react";

import styles from "./overflow-menu.module.css";

export type OverflowItem = { label: string; onSelect?: () => void; danger?: boolean; note?: string };

/** The mobile design's ⋯ menu on detail screens. Hidden above 650px, where the page shows its own buttons. */
export function OverflowMenu({ label, items }: { label: string; items: OverflowItem[] }) {
  const menu = useRef<HTMLDetailsElement>(null);
  return (
    <details ref={menu} className={styles.menu}>
      <summary aria-label={label}>
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="currentColor">
          <circle cx="12" cy="5" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="12" cy="19" r="1.8" />
        </svg>
      </summary>
      <ul>
        {items.map((item) => (
          <li key={item.label}>
            <button type="button" data-danger={item.danger || undefined} disabled={!item.onSelect} title={item.note}
              onClick={() => {
                if (menu.current) menu.current.open = false;
                item.onSelect?.();
              }}>
              {item.label}{item.note && <small>{item.note}</small>}
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}
