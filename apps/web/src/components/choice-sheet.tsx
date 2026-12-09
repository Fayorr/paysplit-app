"use client";

import { useEffect, useId, useRef } from "react";

import styles from "./choice-sheet.module.css";

export type Choice = { id: string; label: string; detail?: string; accent?: string };

/** The mobile design's "Choose Wallet" / "Choose Beneficiary" bottom sheet. */
export function ChoiceSheet({ title, description, choices, onChoose, onClose }: {
  title: string;
  description: string;
  choices: Choice[];
  onChoose: (id: string) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);

  return (
    <dialog ref={dialog} className={styles.sheet} aria-labelledby={titleId}
      onClose={(event) => { event.stopPropagation(); onClose(); }}
      onCancel={(event) => event.stopPropagation()}>
      <header>
        <h2 id={titleId}>{title}</h2>
        <p>{description}</p>
        <button type="button" className={styles.close} aria-label="Close" onClick={() => dialog.current?.close()}>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="m9 9 6 6m0-6-6 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
        </button>
      </header>
      <ul>
        {choices.map((choice) => (
          <li key={choice.id}>
            <button type="button" onClick={() => { onChoose(choice.id); dialog.current?.close(); }}>
              {choice.accent && <span className={styles.dot} style={{ background: choice.accent }} aria-hidden="true" />}
              <span><strong>{choice.label}</strong>{choice.detail && <small>{choice.detail}</small>}</span>
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="m9 6 6 6-6 6" fill="none" stroke="#98a2b3" strokeWidth="1.8" strokeLinecap="round" /></svg>
            </button>
          </li>
        ))}
      </ul>
    </dialog>
  );
}
