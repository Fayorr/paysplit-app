"use client";

import type { NotificationPreferences } from "@paysplit/contracts/monnify-sandbox";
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
import { Skeleton } from "@/components/skeleton";
import { authRequest } from "@/lib/api/auth";
import { getNotificationPreferences, saveNotificationPreferences } from "@/lib/api/monnify-sandbox";
import { getWallets } from "@/lib/api/wallets";
import { accountNumberText, bankNameText, salaryAmountText, useSalaryDetails } from "@/lib/use-salary-details";

import styles from "./settings.module.css";

const channels = ["Email Notifications", "Push Notifications", "SMS Alerts"] as const;
const preferences: { key: keyof NotificationPreferences; label: string }[] = [
  { key: "salaryReceived", label: "Salary received" },
  { key: "disbursementReceipts", label: "Receipts for successful transfers" },
  { key: "monthlySummary", label: "Split summaries" },
];
type MobileSection = "details" | "account" | "notifications" | "password";
const sectionTitles: Record<MobileSection, string> = {
  details: "Profile Details",
  account: "Account Details",
  notifications: "Notification",
  password: "Password",
};

function Chevron() {
  return <svg className="chevron" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="m9 6 6 6-6 6" fill="none" stroke="#98a2b3" strokeWidth="1.8" strokeLinecap="round" /></svg>;
}

const verificationLabels = { not_started: "Pending", in_progress: "In progress", complete: "Sandbox complete" };

export function Settings() {
  return (
    <AccountWorkspace title="Profile & Settings">
      {(overview) => <SettingsContent overview={overview} />}
    </AccountWorkspace>
  );
}

/** Renders the full layout at once; account details stream in when the profile arrives. */
function SettingsContent({ overview }: { overview: ProfileOverview | null }) {
  const account = overview?.account;
  const profile = overview?.profile ?? null;
  const router = useRouter();
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [walletState, setWalletState] = useState<"loading" | "ready" | "error">("loading");
  const [copyStatus, setCopyStatus] = useState("");
  const [channel, setChannel] = useState<typeof channels[number]>("Email Notifications");
  const [notifications, setNotifications] = useState<NotificationPreferences | null>(null);
  const [notificationStatus, setNotificationStatus] = useState("");
  const [section, setSection] = useState<MobileSection | null>(null);
  const salary = useSalaryDetails();
  const [signingOut, setSigningOut] = useState<"" | "confirm" | "busy" | "failed">("");
  const identity = useIdentityProgress(account?.id);
  const verificationStatus = identity.status === "ready" ? verificationLabels[identity.progress.stage]
    : identity.status === "loading" ? <Skeleton width={96} height={14} /> : "Unavailable";
  const fullName = account ? [account.firstName, account.lastName].filter(Boolean).join(" ") || "Your account" : "";
  const initials = account ? [account.firstName, account.lastName].flatMap((name) => Array.from(name).slice(0, 1)).join("") || "PS" : "";
  const nameText = account ? fullName : <Skeleton width={150} height="0.9em" />;
  const accountId = account ? account.id : <Skeleton width={220} height={14} />;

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

  useEffect(() => {
    const controller = new AbortController();
    getNotificationPreferences(controller.signal).then(
      (result) => { if (!controller.signal.aborted) setNotifications(result); },
      () => { if (!controller.signal.aborted) setNotificationStatus("Could not load your email preferences."); },
    );
    return () => controller.abort();
  }, []);

  async function toggle(key: keyof NotificationPreferences, value: boolean) {
    if (!notifications) return;
    const next = { ...notifications, [key]: value };
    setNotifications(next);
    try {
      await saveNotificationPreferences(next);
      setNotificationStatus("Email preferences saved.");
    } catch {
      setNotifications(notifications);
      setNotificationStatus("Could not save your email preferences.");
    }
  }

  async function copyId() {
    try {
      if (!account) return;
      await navigator.clipboard.writeText(account.id);
      setCopyStatus("Account ID copied.");
    } catch {
      setCopyStatus("Could not copy the account ID.");
    }
  }

  async function signOut() {
    setSigningOut("busy");
    try {
      await authRequest<void>("sign-out", { method: "POST" });
      router.replace("/sign-in");
    } catch {
      setSigningOut("failed");
    }
  }

  const emailToggles = preferences.map(({ key, label }) => (
    <label className={styles.preference} key={key}>{label}
      <input type="checkbox" role="switch" checked={notifications?.[key] ?? false} disabled={!notifications}
        onChange={(event) => void toggle(key, event.target.checked)} />
    </label>
  ));

  const mobile = (
    <div className={styles.mobile}>
      {section === null ? (
        <nav className={styles.menu} aria-label="Profile">
          <button type="button" className={styles.menuProfile} onClick={() => setSection("details")}>
            <span className={styles.avatar} aria-hidden="true">{initials.toLocaleUpperCase("en-NG")}</span>
            <span><strong>{nameText}</strong><small>{account ? account.email : <Skeleton width={170} height={12} />}</small></span>
            <Chevron />
          </button>
          <p className={styles.accountId}>Account ID: <span>{accountId}</span>
            <button type="button" aria-label="Copy account ID" onClick={() => void copyId()}>
              <Image src="/account/copy.svg" width={18} height={18} alt="" />
            </button>
          </p>
          {copyStatus && <p role="status" className={styles.menuStatus}>{copyStatus}</p>}
          <h2>Main</h2>
          <ul>
            <li><button type="button" onClick={() => setSection("account")}>Account Details<Chevron /></button></li>
            <li><button type="button" onClick={() => setSection("notifications")}>Notification Preference<Chevron /></button></li>
            <li><Link href="/onboarding">Identity Verification<small>{verificationStatus}</small><Chevron /></Link></li>
          </ul>
          <h2>Security</h2>
          <ul>
            <li><button type="button" onClick={() => setSection("password")}>Change Password<Chevron /></button></li>
          </ul>
          <h2>Actions</h2>
          <ul>
            <li>
              {signingOut === "" ? <button type="button" className={styles.danger} onClick={() => setSigningOut("confirm")}>Logout</button> : (
                <div className={styles.confirm}>
                  <span>{signingOut === "failed" ? "Could not sign out. Try again." : "Sign out of PaySplit?"}</span>
                  <button type="button" onClick={() => setSigningOut("")} disabled={signingOut === "busy"}>Cancel</button>
                  <button type="button" className={styles.danger} disabled={signingOut === "busy"} onClick={() => void signOut()}>
                    {signingOut === "busy" ? "Signing out…" : "Sign out"}
                  </button>
                </div>
              )}
            </li>
          </ul>
        </nav>
      ) : (
        <section className={styles.subscreen} aria-labelledby="profile-section">
          <header>
            <button type="button" aria-label="Back to Profile" onClick={() => setSection(null)}>
              <Image src="/onboarding/previous.svg" width={18} height={18} alt="" />
            </button>
            <h2 id="profile-section">{sectionTitles[section]}</h2>
          </header>
          {section === "details" && (
            <div className={styles.stack}>
              <span className={styles.bigAvatar} aria-hidden="true">{initials.toLocaleUpperCase("en-NG")}</span>
              <label>Full Name<input value={fullName} readOnly /></label>
              <label>Email Address<input type="email" value={account?.email ?? ""} readOnly /></label>
              <label>Mobile Phone Number<input type="tel" value={profile?.phoneNumber ?? ""} placeholder={account ? "Add in profile setup" : ""} readOnly /></label>
              <label>Employer<input value={salary.income?.employer ?? ""} placeholder={salary.loading ? "" : "Not set"} readOnly /></label>
              <label>Monthly Salary Amount<input value={salaryAmountText(salary)} placeholder={salary.loading ? "" : "Not set"} readOnly /></label>
              <PaydayCard location="settings" />
            </div>
          )}
          {section === "account" && (
            <div className={styles.accountCard}>
              <span>Account Number</span>
              <strong>{accountNumberText(salary)}</strong>
              <dl>
                <div><dt>Account Name</dt><dd>{nameText}</dd></div>
                <div><dt>Bank Name</dt><dd>{bankNameText(salary)}</dd></div>
              </dl>
              <p>{salary.account ? "Your dedicated salary collection account. Give these details to your payroll team." : "Your dedicated account appears once it has been set up."}</p>
              {salary.account && <Link className={frame.secondary} href="/dashboard/disbursements">Sandbox disbursements</Link>}
            </div>
          )}
          {section === "notifications" && (
            <div className={styles.stack}>
              <div className={styles.toggles}>{emailToggles}</div>
              <p aria-live="polite">{notificationStatus || "These are email notifications. Failed-transfer alerts and security notices are always sent. Push and SMS are not available in this release."}</p>
            </div>
          )}
          {section === "password" && (
            <div className={styles.stack}>
              <p>To change your password, we send a six-digit code to {account?.email ?? "your email address"}. Enter it with your new password.</p>
              <Link className={frame.primary} href="/forgot-password">Change Password</Link>
            </div>
          )}
        </section>
      )}
    </div>
  );

  return (
    <>
    {mobile}
    <div className={`${frame.surface} ${styles.layout}`}>
      <aside className={styles.sidebar} aria-label="Account summary">
        <section className={styles.profileCard}>
          <div className={styles.identity}>
            <span aria-hidden="true">{initials.toLocaleUpperCase("en-NG")}</span>
            <div><h2>{nameText}</h2><p>Email verified</p></div>
          </div>
          <dl>
            <div><dt>Account ID</dt><dd><span title={account?.id}>{accountId}</span>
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
            <strong className={styles.number}>{salary.loading ? <Skeleton width={150} height="0.9em" /> : accountNumberText(salary)}</strong>
            <p>{salary.loading ? <Skeleton width={200} height={14} /> : salary.account ? `${salary.account.bankName} · ${fullName}` : "Your dedicated account appears once it has been set up."}</p>
            {salary.account && <Link className={frame.secondary} href="/dashboard/disbursements">Sandbox disbursements</Link>}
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
          <label>First name<input value={account?.firstName ?? ""} readOnly /></label>
          <label>Last name<input value={account?.lastName ?? ""} readOnly /></label>
          <label>Email address<input type="email" value={account?.email ?? ""} readOnly /></label>
          <label>Phone Number<input type="tel" value={profile?.phoneNumber ?? ""} placeholder={account ? "Add in profile setup" : ""} readOnly /></label>
        </div>
        <h2>Salary Income Source</h2>
        <div className={`${styles.box} ${styles.fields}`}>
          <label className={styles.wide}>Employer<input value={salary.income?.employer ?? ""} placeholder={salary.loading ? "" : "Not set"} readOnly /></label>
          <label>Monthly Salary Amount<input value={salaryAmountText(salary)} placeholder={salary.loading ? "" : "Not set"} readOnly /></label>
          <PaydayCard location="settings" />
        </div>
        <h2>Notifications</h2>
        <div className={styles.box}>
          <div className={styles.channels} role="group" aria-label="Notification channel">
            {channels.map((name) => (
              <button key={name} type="button" aria-pressed={name === channel} onClick={() => setChannel(name)}>{name}</button>
            ))}
          </div>
          <p aria-live="polite">{channel === "Email Notifications"
            ? notificationStatus || "Failed-transfer alerts and security notices are always sent."
            : `${channel} are not available in this release.`}</p>
          {channel === "Email Notifications" && emailToggles}
        </div>
        <h2>Security</h2>
        <div className={`${styles.box} ${styles.security}`}>
          <div><strong>Password</strong><p>Request a reset code to change your password.</p></div>
          <Link className={frame.secondary} href="/forgot-password">Change password</Link>
        </div>
      </div>
    </div>
    </>
  );
}
