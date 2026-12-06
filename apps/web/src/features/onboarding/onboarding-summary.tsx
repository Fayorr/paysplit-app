"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef } from "react";

import styles from "./onboarding-summary.module.css";

export function OnboardingSummary({ onClose, openChecklist }: { onClose: () => void; openChecklist: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  return (
    <dialog ref={dialog} className={styles.dialog} aria-labelledby="onboarding-summary-title" onClose={onClose}>
      <header className={styles.header}>
        <h2 id="onboarding-summary-title">Complete Onboarding</h2>
        <button type="button" aria-label="Close onboarding overview" onClick={() => dialog.current?.close()}>
          <Image src="/auth/close.svg" width={24} height={24} alt="" />
        </button>
      </header>
      <div className={styles.panel}>
        <div className={styles.overview}>
          <div>
            <h3>Complete your account setup</h3>
            <p>Verify your identity and prepare your account to receive and split salary deposits.</p>
          </div>
          <div className={styles.ring} aria-label="1 of 3 phases complete">
            <Image src="/onboarding/onboarding-ring-base.svg" width={118} height={118} alt="" />
            <Image className={styles.progress} src="/onboarding/onboarding-ring-progress.svg" width={59} height={66.289} alt="" />
            <span>33%</span>
          </div>
        </div>
        <ol className={styles.steps}>
          <li>
            <div><h3>Signup Account</h3><p>Create and verify your PaySplit account.</p></div>
            <span className={styles.done}><Image src="/onboarding/onboarding-done.svg" width={18} height={18} alt="" /> Done</span>
          </li>
          <li>
            <div><h3>Complete KYC</h3><p>Verify using a government-issued ID.</p></div>
            <Link href="/onboarding" className={styles.start} aria-label="Start identity verification">Start</Link>
          </li>
          <li>
            <div><h3>Setup Checklist</h3><p>Set your payday and prepare your first split rule.</p></div>
            <button type="button" className={styles.start} aria-label="Start the setup checklist" onClick={openChecklist}>Start</button>
          </li>
        </ol>
      </div>
    </dialog>
  );
}
