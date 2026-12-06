"use client";

import type { Account } from "@paysplit/contracts/auth";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { authRequest } from "@/lib/api/auth";

import styles from "./customer-actions.module.css";

export function CustomerActions({ account }: { account?: Account }) {
  const [sessionAccount, setSessionAccount] = useState<Account>();

  useEffect(() => {
    if (account) return;

    const request = new AbortController();
    authRequest<Account>("session", { signal: request.signal }).then(
      (session) => { if (!request.signal.aborted) setSessionAccount(session); },
      () => undefined,
    );
    return () => request.abort();
  }, [account]);

  const activeAccount = account ?? sessionAccount;
  return activeAccount && <AccountMenus account={activeAccount} />;
}

function AccountMenus({ account }: { account: Account }) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");
  const name = account.firstName || "Account";

  async function signOut() {
    setSigningOut(true);
    setError("");
    try {
      await authRequest<void>("sign-out", { method: "POST" });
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
      <details>
        <summary className={styles.profile}>
          <span className={styles.avatar} aria-hidden="true">{name[0].toLocaleUpperCase("en-NG")}</span>
          <span className={styles.name}>{name}</span>
          <span className={styles.sr}>Account menu</span>
        </summary>
        <div className={styles.menu}>
          <Link href="/settings">Profile &amp; Settings</Link>
          <Link href="/onboarding">Identity verification</Link>
          <button type="button" disabled={signingOut} onClick={() => void signOut()}>
            {signingOut ? "Signing out…" : "Sign out"}
          </button>
          {error && <p role="alert">{error}</p>}
        </div>
      </details>
    </div>
  );
}
