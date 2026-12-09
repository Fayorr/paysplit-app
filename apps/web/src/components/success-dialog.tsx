"use client";

import Link from "next/link";
import { useEffect, useId, useRef } from "react";

import { SuccessArtwork } from "@/features/auth/success-artwork";

import styles from "./success-dialog.module.css";

/** The design's "Created Successfully" confirmation with Close and Go Home. */
export function SuccessDialog({ title, message, onClose }: { title: string; message: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);

  return (
    <dialog ref={dialog} className={styles.dialog} aria-labelledby={titleId} onClose={onClose}>
      <div className={styles.art}><SuccessArtwork /></div>
      <h2 id={titleId}>{title}</h2>
      <p>{message}</p>
      <div className={styles.actions}>
        <button type="button" onClick={() => dialog.current?.close()}>Close</button>
        <Link href="/dashboard">Go Home</Link>
      </div>
    </dialog>
  );
}
