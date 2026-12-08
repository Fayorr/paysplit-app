"use client";

import Image from "next/image";
import { useEffect, useId, type ReactNode, type RefObject } from "react";

import styles from "./form-dialog.module.css";

export function FormDialog({ dialog, title, description, busy, onClose, children }: {
  dialog: RefObject<HTMLDialogElement | null>;
  title: string;
  description?: string;
  busy: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const titleId = useId();

  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [dialog]);

  return (
    <dialog ref={dialog} className={styles.dialog} aria-labelledby={titleId}
      onClose={(event) => { if (event.target === event.currentTarget) onClose(); }}
      onCancel={(event) => { if (event.target === event.currentTarget && busy) event.preventDefault(); }}>
      <header className={styles.header}>
        <h2 id={titleId}>{title}</h2>
        {description && <p>{description}</p>}
        <button className={styles.close} type="button" aria-label="Close" disabled={busy}
          onClick={() => dialog.current?.close()}>
          <Image src="/auth/close.svg" width={24} height={24} alt="" />
        </button>
      </header>
      {children}
    </dialog>
  );
}

export function FormDialogActions({ children }: { children: ReactNode }) {
  return (
    <>
      <Image className={styles.divider} src="/wallets/dialog-divider.svg" width={678} height={25} alt="" />
      <div className={styles.actions}>{children}</div>
    </>
  );
}
