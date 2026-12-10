"use client";

import type { Account } from "@paysplit/contracts/auth";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { authRequest } from "@/lib/api/auth";
import { accountNumberText, bankNameText, useSalaryDetails } from "@/lib/use-salary-details";

import { Skeleton } from "./skeleton";
import styles from "./customer-actions.module.css";

export function CustomerActions({ account }: { account?: Account }) {
  const [sessionAccount, setSessionAccount] = useState<Account | null>();

  useEffect(() => {
    if (account) return;

    const request = new AbortController();
    authRequest<Account>("session", { signal: request.signal }).then(
      (session) => { if (!request.signal.aborted) setSessionAccount(session); },
      () => { if (!request.signal.aborted) setSessionAccount(null); },
    );
    return () => request.abort();
  }, [account]);

  const activeAccount = account ?? sessionAccount;
  if (activeAccount) return <AccountMenus account={activeAccount} />;
  return activeAccount === undefined && <CustomerActionsSkeleton />;
}

/** Holds the space of the search, notification and account controls until the account loads. */
export function CustomerActionsSkeleton() {
  return (
    <div className={styles.actions} aria-hidden="true">
      <Skeleton width={40} height={40} radius={12} />
      <Skeleton width={40} height={40} radius={12} />
      <Skeleton width={84} height={40} radius={12} />
    </div>
  );
}

function AccountMenus({ account }: { account: Account }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const confirmButton = useRef<HTMLButtonElement>(null);
  const [confirming, setConfirming] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");
  const salary = useSalaryDetails();
  const name = account.firstName || "Account";
  const fullName = [account.firstName, account.lastName].filter(Boolean).join(" ") || name;
  const initial = Array.from(name)[0].toLocaleUpperCase("en-NG");

  useEffect(() => {
    if (confirming) confirmButton.current?.focus();
  }, [confirming]);

  async function signOut() {
    setSigningOut(true);
    setError("");
    try {
      await authRequest<void>("sign-out", { method: "POST" });
      dialog.current?.close();
      router.replace("/sign-in");
    } catch {
      setError("Could not sign out. Try again.");
      setSigningOut(false);
    }
  }

  return (
    <div className={styles.actions}>
      <details>
        <summary aria-label="Find a section">
          <Image src="/dashboard/search.svg" alt="" width={20} height={20} />
        </summary>
        <div className={styles.menu}>
          <Link href="/dashboard">Dashboard</Link>
          <Link href="/transactions">Transactions</Link>
          <Link href="/destinations">Wallets</Link>
          <Link href="/destinations/beneficiaries">Beneficiaries</Link>
          <Link href="/split-rules">Split Rules</Link>
          <Link href="/analytics">Analytics</Link>
        </div>
      </details>
      <details>
        <summary aria-label="Notifications">
          <Image src="/dashboard/bell.svg" alt="" width={24} height={24} />
        </summary>
        <div className={styles.menu}>
          <Link href="/onboarding">Complete onboarding</Link>
        </div>
      </details>
      <button type="button" className={styles.profile} aria-label="Account menu" aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}>
          <span className={styles.avatar} aria-hidden="true">{initial}</span>
          <span className={styles.name}>{name}</span>
      </button>
      <dialog ref={dialog} className={styles.accountDialog} aria-labelledby="account-dialog-title"
        onClose={() => { setConfirming(false); setError(""); }} onCancel={(event) => {
          if (signingOut) event.preventDefault();
        }}>
        {confirming ? (
          <>
            <div className={styles.confirmHeader}>
              <h2 id="account-dialog-title">Sign out of PaySplit?</h2>
              <p>You’ll need to sign in again to access your account.</p>
              {error && <p role="alert">{error}</p>}
            </div>
            <Image className={styles.divider} src="/onboarding/account-dialog-divider.svg" width={400} height={25} alt="" />
            <div className={styles.dialogActions}>
              <button className={styles.secondary} ref={confirmButton} type="button" disabled={signingOut}
                onClick={() => { setConfirming(false); setError(""); }}>Cancel</button>
              <button className={styles.primary} type="button" disabled={signingOut} onClick={() => void signOut()}>
                {signingOut ? "Signing out…" : "Sign out"}
              </button>
            </div>
          </>
        ) : (
          <>
            <header className={styles.accountHeader}>
              <span className={styles.avatar} aria-hidden="true">{initial}</span>
              <div><h2 id="account-dialog-title">{fullName}</h2><p>Email verified</p></div>
              <button className={styles.close} type="button" aria-label="Close account details" onClick={() => dialog.current?.close()}>
                <Image src="/auth/close.svg" width={24} height={24} alt="" />
              </button>
            </header>
            <dl className={styles.accountDetails}>
              <div><dt>Account Number</dt><dd className={styles.accountNumber}>{accountNumberText(salary)}</dd></div>
              <div><dt>Account Name</dt><dd>{fullName}</dd></div>
              <div><dt>Bank Name</dt><dd>{bankNameText(salary)}</dd></div>
            </dl>
            <Image className={styles.divider} src="/onboarding/account-dialog-divider.svg" width={400} height={25} alt="" />
            <div className={styles.dialogActions}>
              <button className={styles.secondary} type="button" onClick={() => setConfirming(true)}>Log Out</button>
              <Link className={styles.primary} href="/settings" onClick={() => dialog.current?.close()}>View Profile</Link>
            </div>
          </>
        )}
      </dialog>
    </div>
  );
}
