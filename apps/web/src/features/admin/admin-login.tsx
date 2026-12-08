"use client";

import { loginSchema } from "@paysplit/contracts/auth";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Field, PasswordField } from "@/features/auth/auth-fields";
import { getAdminSession } from "@/lib/api/admin";
import { authRequest } from "@/lib/api/auth";
import { ApiRequestError } from "@/lib/api/client";

import { AdminBrand } from "./admin-shell";
import styles from "./admin.module.css";

export function AdminLogin() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const input = new FormData(event.currentTarget);
    const parsed = loginSchema.safeParse({
      email: input.get("email"), password: input.get("password"), remember: input.has("remember"),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check your sign-in details.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await authRequest("sign-in", { body: parsed.data });
      await getAdminSession();
      const next = new URLSearchParams(window.location.search).get("next") ?? "";
      router.replace(/^\/admin(?:\/settings|\/users(?:\/[0-9a-f-]{36})?)?$/i.test(next) ? next : "/admin");
    } catch (failure) {
      setError(failure instanceof ApiRequestError ? failure.message : "Could not sign in. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.loginPage}>
      <header><AdminBrand href="/" /></header>
      <main>
        <form className={styles.loginForm} onSubmit={submit}>
          <div className={styles.loginIntro}>
            <h1>Welcome back!</h1>
            <p>Please enter your details to log in to your admin account.</p>
          </div>
          <Field id="admin-email" label="Email" name="email" type="email" placeholder="Enter your email" autoComplete="username" required />
          <PasswordField id="admin-password" label="Password" name="password" placeholder="Enter your password"
            autoComplete="current-password" required />
          <div className={styles.loginOptions}>
            <label><input name="remember" type="checkbox" /> Remember for 30 days</label>
            <Link href="/forgot-password">Forgot password</Link>
          </div>
          {error && <p className={styles.error} role="alert">{error}</p>}
          <button className={styles.primary} disabled={busy} type="submit">{busy ? "Signing in…" : "Confirm"}</button>
        </form>
      </main>
      <footer><span>PaySplit</span><Link href="/">Back to PaySplit</Link></footer>
    </div>
  );
}
