"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef } from "react";

import type { IdentityProgressState } from "@/types/pages/onboarding";

import styles from "./onboarding-summary.module.css";

export function OnboardingSummary({ identity, onClose, openChecklist }: {
  identity: IdentityProgressState;
  onClose: () => void;
  openChecklist: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = identity.status === "ready" ? identity.progress.stage : null;
  const completed = stage === "complete" ? 2 : 1;
  const percentage = Math.round(completed / 3 * 100);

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
          <div className={styles.ring} role="img" aria-label={`${completed} of 3 phases complete`}
            style={{ backgroundImage: `conic-gradient(#33a7f5 ${percentage}%, #eaf6ff 0)` }}>
            <span aria-hidden="true">{percentage}%</span>
          </div>
        </div>
        <ol className={styles.steps}>
          <li>
            <div><h3>Signup Account</h3><p>Create and verify your PaySplit account.</p></div>
            <Done />
          </li>
          <li>
            <div>
              <h3>Complete KYC</h3>
              <p>{stage === "complete" ? "Identity and liveness checks completed in sandbox." : "Verify using a government-issued ID."}</p>
            </div>
            {stage === "complete" && <Done />}
            {stage === "not_started" && <Link href="/onboarding" className={styles.start} aria-label="Start identity verification">Start</Link>}
            {stage === "in_progress" && <Link href="/onboarding" className={styles.start} aria-label="Continue identity verification">Continue</Link>}
            {identity.status === "loading" && <span className={styles.done} role="status">Checking…</span>}
            {identity.status === "error" && <Link href="/onboarding" className={styles.start} aria-label="View identity verification status">View status</Link>}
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

function Done() {
  return <span className={styles.done}><Image src="/onboarding/onboarding-done.svg" width={18} height={18} alt="" /> Done</span>;
}
