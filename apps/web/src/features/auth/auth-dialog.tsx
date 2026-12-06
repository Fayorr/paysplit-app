"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";

import styles from "./auth.module.css";

export function AuthDialog({ mode, closeHref, children }: {
  mode: string;
  closeHref: "/" | "/dashboard";
  children: ReactNode;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (!element || element.matches(":modal")) return;
    element.open = false;
    element.showModal();
  }, []);

  return (
    <dialog ref={dialog} open className={styles.panel} data-mode={mode} aria-labelledby="auth-title"
      onCancel={(event) => { event.preventDefault(); router.replace(closeHref); }}>
      {closeHref === "/" && (
        <Link href={closeHref} replace className={styles.close} aria-label="Close and return home">
          <Image src="/auth/close.svg" width={24} height={24} alt="" />
        </Link>
      )}
      {children}
    </dialog>
  );
}
