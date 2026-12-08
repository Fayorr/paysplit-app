"use client";

import { adminProfileSchema } from "@paysplit/contracts/admin";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { saveAdminProfile } from "@/lib/api/admin";
import { ApiRequestError } from "@/lib/api/client";

import { AdminHeading } from "./admin-overview";
import { AdminAvatar, adminName, signOutAdmin, useAdmin } from "./admin-shell";
import { AdminPanel, adminDate } from "./admin-tables";
import styles from "./admin.module.css";

export function AdminSettings() {
  const { account, updateAccount } = useAdmin();
  const router = useRouter();
  const [busy, setBusy] = useState<"save" | "sign-out" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const values = new FormData(event.currentTarget);
    const input = adminProfileSchema.safeParse({
      firstName: values.get("firstName"), lastName: values.get("lastName"), phone: values.get("phone"),
    });
    setNotice("");
    if (!input.success) {
      setError(input.error.issues[0]?.message ?? "Check your personal details.");
      return;
    }

    setBusy("save");
    setError("");
    try {
      updateAccount(await saveAdminProfile(input.data));
      setNotice("Personal details updated.");
    } catch (failure) {
      setError(failure instanceof ApiRequestError ? failure.message : "Could not save your changes.");
    } finally {
      setBusy(null);
    }
  }

  async function logout() {
    if (busy) return;
    setBusy("sign-out");
    setError("");
    try {
      await signOutAdmin();
      router.replace("/admin/login");
    } catch {
      setError("Could not sign out. Try again.");
      setBusy(null);
    }
  }

  const name = adminName(account);
  return <main className={styles.main}>
    <AdminHeading title="Settings" breadcrumbs={<span aria-current="page">Settings</span>} />
    <div className={`${styles.surface} ${styles.profilePanels}`}>
      <section className={styles.settingsAccount} aria-label="Admin account">
        <div className={styles.rowActions}><AdminAvatar name={name} /><div><h2>{name}</h2><small>Local Admin</small></div></div>
        <dl className={styles.settingsIdentity}>
          <div><dt>Account ID</dt><dd>{account.email}</dd></div>
          <div><dt>Created</dt><dd>{adminDate(account.createdAt)}</dd></div>
        </dl>
        <button type="button" className={styles.outline} disabled={Boolean(busy)} onClick={() => void logout()}>
          {busy === "sign-out" ? "Signing out…" : "Sign Out"}
        </button>
      </section>
      <div className={styles.settingsForms}>
        <AdminPanel title="Personal details">
          <form className={styles.profileForm} onSubmit={submit}>
            <div className={styles.fields}>
              <label>First name<input name="firstName" defaultValue={account.firstName} required maxLength={100} autoComplete="given-name" /></label>
              <label>Last name<input name="lastName" defaultValue={account.lastName} required maxLength={100} autoComplete="family-name" /></label>
              <label>Email address<input type="email" value={account.email} readOnly /></label>
              <label>Phone Number<input name="phone" type="tel" defaultValue={account.phone} placeholder="+234…" autoComplete="tel" /></label>
            </div>
            {error && <p role="alert" className={styles.error}>{error}</p>}
            {notice && <p role="status" className={styles.success}>{notice}</p>}
            <button className={styles.primary} type="submit" disabled={Boolean(busy)}>{busy === "save" ? "Saving…" : "Save changes"}</button>
          </form>
        </AdminPanel>
        <AdminPanel title="Security">
          <div className={styles.security}>
            <div><strong>Password</strong><p>Use a verification code sent to your email to change your password.</p></div>
            <Link className={styles.outline} href="/forgot-password">Change password</Link>
          </div>
        </AdminPanel>
      </div>
    </div>
  </main>;
}
