"use client";

import type { ProfileOverview } from "@paysplit/contracts/profile";
import type { Wallet } from "@paysplit/contracts/wallets";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { AccountWorkspace } from "@/components/account-workspace";
import frame from "@/components/account-workspace.module.css";
import { WalletSummary } from "@/features/dashboard/dashboard-activity";
import { useIdentityProgress } from "@/features/onboarding/use-identity-progress";
import { PaydayCard } from "@/features/salary-preferences/payday-card";
import { getWallets } from "@/lib/api/wallets";

import styles from "./settings.module.css";

const channels = ["Push Notifications", "SMS Alerts", "Email Notifications"] as const;
const preferences = ["Salary deposit alerts", "Split activity alerts", "Wallet activity alerts"];
const verificationLabels = { not_started: "Pending", in_progress: "In progress", complete: "Sandbox complete" };

export function Settings() {
  return (
    <AccountWorkspace title="Profile & Settings">
      {(overview) => <SettingsContent overview={overview} />}
    </AccountWorkspace>
  );
}

function SettingsContent({ overview: { account, profile } }: { overview: ProfileOverview }) {
  const router = useRouter();
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [walletState, setWalletState] = useState<"loading" | "ready" | "error">("loading");
  const [copyStatus, setCopyStatus] = useState("");
  const [channel, setChannel] = useState<typeof channels[number]>("Push Notifications");
  const identity = useIdentityProgress(account.id);
  const verificationStatus = identity.status === "ready" ? verificationLabels[identity.progress.stage]
    : identity.status === "loading" ? "Checking…" : "Unavailable";
  const fullName = [account.firstName, account.lastName].filter(Boolean).join(" ") || "Your account";
  const initials = [account.firstName, account.lastName].flatMap((name) => Array.from(name).slice(0, 1)).join("") || "PS";

  useEffect(() => {
    const controller = new AbortController();
    getWallets(controller.signal).then(
      (result) => {
        if (controller.signal.aborted) return;
        setWallets(result);
        setWalletState("ready");
      },
      () => { if (!controller.signal.aborted) setWalletState("error"); },
    );
    return () => controller.abort();
  }, []);

  async function copyId() {
    try {
      await navigator.clipboard.writeText(account.id);
      setCopyStatus("Account ID copied.");
    } catch {
      setCopyStatus("Could not copy the account ID.");
    }
  }

  return (
    <div className={`${frame.surface} ${styles.layout}`}>
      <aside className={styles.sidebar} aria-label="Account summary">
        <section className={styles.profileCard}>
          <div className={styles.identity}>
            <span aria-hidden="true">{initials.toLocaleUpperCase("en-NG")}</span>
            <div><h2>{fullName}</h2><p>Email verified</p></div>
          </div>
          <dl>
            <div><dt>Account ID</dt><dd><span title={account.id}>{account.id}</span>
              <button type="button" aria-label="Copy account ID" onClick={() => void copyId()}>
                <Image src="/account/copy.svg" width={24} height={24} alt="" />
              </button>
            </dd></div>
            <div><dt>Identity verification</dt><dd>{verificationStatus}</dd></div>
          </dl>
          {copyStatus && <p role="status">{copyStatus}</p>}
          <Link className={frame.secondary} href="/onboarding">Manage verification</Link>
        </section>
        <section className={styles.group}>
          <h2 id="salary-account">Account Details</h2>
          <div className={styles.box}>
            <span>Salary Account Number</span>
            <strong className={styles.number}>—</strong>
            <p>Your dedicated account will appear when salary deposits are enabled.</p>
          </div>
          <WalletSummary wallets={wallets} loading={walletState === "loading"} unavailable={walletState === "error"}
            create={() => router.push("/destinations")} />
          <h2>Here to help</h2>
          <div className={styles.box}><Link href="/#contact">Contact support →</Link></div>
        </section>
      </aside>

      <div className={styles.group}>
        <h2>Personal details</h2>
        <div className={`${styles.box} ${styles.fields}`}>
          <label>First name<input value={account.firstName} readOnly /></label>
          <label>Last name<input value={account.lastName} readOnly /></label>
          <label>Email address<input type="email" value={account.email} readOnly /></label>
          <label>Phone Number<input type="tel" value={profile?.phoneNumber ?? ""} placeholder="Add in profile setup" readOnly /></label>
        </div>
        <h2>Salary Income Source</h2>
        <div className={`${styles.box} ${styles.fields}`}>
          <label className={styles.wide}>Employer<input placeholder="Available with payroll setup" disabled /></label>
          <label>Monthly Salary Amount<input placeholder="₦ —" disabled /></label>
          <PaydayCard location="settings" />
        </div>
        <h2>Notifications</h2>
        <div className={styles.box}>
          <div className={styles.channels} role="group" aria-label="Notification channel">
            {channels.map((name) => (
              <button key={name} type="button" aria-pressed={name === channel} onClick={() => setChannel(name)}>{name}</button>
            ))}
          </div>
          <p aria-live="polite">{channel} settings are currently unavailable.</p>
          {preferences.map((name) => (
            <label className={styles.preference} key={name}>{name}<input type="checkbox" role="switch" disabled /></label>
          ))}
        </div>
        <h2>Security</h2>
        <div className={`${styles.box} ${styles.security}`}>
          <div><strong>Password</strong><p>Request a reset code to change your password.</p></div>
          <Link className={frame.secondary} href="/forgot-password">Change password</Link>
        </div>
      </div>
    </div>
  );
}
