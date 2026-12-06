"use client";

import {
  emailSchema,
  loginSchema,
  passwordResetSchema,
  registrationSchema,
  verificationSchema,
} from "@paysplit/contracts/auth";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import { authRequest } from "@/lib/api/auth";
import { ApiRequestError } from "@/lib/api/client";
import type { AuthPage } from "@/types/pages/auth";

import { CodeField, Field, PasswordField } from "./auth-fields";
import styles from "./auth.module.css";

const copy = {
  "sign-in": {
    title: "Welcome back!",
    description: "Please enter your details, to log in to your account",
    action: "Confirm",
    footer: "Don’t have an account?",
    link: "Create One",
    href: "/sign-up",
    schema: loginSchema,
  },
  "sign-up": {
    title: "Create an account",
    description: "Enter your email to create account",
    action: "Confirm",
    footer: "Already have an account?",
    link: "Sign in",
    href: "/sign-in",
    schema: registrationSchema,
  },
  "verify-email": {
    title: "Please check your email",
    description: "Enter the six-digit code we sent you.",
    action: "Verify email",
    schema: verificationSchema,
  },
  "forgot-password": {
    title: "Forgot password?",
    description: "Enter the email address for your PaySplit account.",
    action: "Send reset code",
    footer: "Remember your password?",
    link: "Sign in",
    href: "/sign-in",
    schema: emailSchema,
  },
  "reset-password": {
    title: "Set a new password",
    description: "Enter the reset code and choose a new password.",
    action: "Reset password",
    schema: passwordResetSchema,
  },
} as const;

const pendingEmailKey = "paysplit:auth-email";

export function AuthPanel({ mode, publicPreview }: { mode: AuthPage; publicPreview: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [failed, setFailed] = useState(false);
  const details = copy[mode];
  const needsCode = mode === "verify-email" || mode === "reset-password";

  useEffect(() => {
    if (needsCode) setEmail(sessionStorage.getItem(pendingEmailKey) ?? "");
  }, [needsCode]);

  function begin() {
    setPending(true);
    setFeedback("");
    setFailed(false);
  }

  function showError(error: unknown) {
    setFailed(true);
    setFeedback(error instanceof ApiRequestError ? error.message : "Something went wrong. Try again.");
  }

  function goToCodePage(address: string, path: "/verify-email" | "/reset-password") {
    sessionStorage.setItem(pendingEmailKey, address);
    router.push(path);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (publicPreview) return;
    const fields = new FormData(event.currentTarget);
    const input = details.schema.safeParse({
      ...Object.fromEntries(fields),
      email: fields.get("email") ?? email,
      remember: fields.has("remember"),
    });

    if (!input.success) {
      setFailed(true);
      setFeedback(input.error.issues[0]?.message ?? "Check your details and try again.");
      return;
    }

    begin();

    try {
      await authRequest<void>(mode, { body: input.data });

      if (mode === "sign-up" || mode === "forgot-password") {
        goToCodePage(input.data.email, mode === "sign-up" ? "/verify-email" : "/reset-password");
      } else {
        sessionStorage.removeItem(pendingEmailKey);
        router.replace(mode === "reset-password" ? "/sign-in" : "/dashboard");
      }
    } catch (error) {
      if (mode === "sign-in" && error instanceof ApiRequestError && error.code === "EMAIL_UNVERIFIED") {
        goToCodePage(input.data.email, "/verify-email");
      } else {
        showError(error);
      }
    } finally {
      setPending(false);
    }
  }

  async function resend(form: HTMLFormElement | null) {
    const address = email || (form ? new FormData(form).get("email") : null);
    const input = emailSchema.safeParse({ email: address });

    if (!input.success) {
      setFailed(true);
      setFeedback("Enter your email address first.");
      return;
    }

    begin();
    try {
      await authRequest<void>(mode === "verify-email" ? "resend-code" : "forgot-password", { body: input.data });
      setFeedback("If that address is eligible, a new code has been sent.");
    } catch (error) {
      showError(error);
    } finally {
      setPending(false);
    }
  }

  return (
    <main className={styles.screen}>
      <section className={styles.panel} aria-labelledby="auth-title">
        <header className={styles.header}>
          <Image src="/auth/auth-mark.svg" width={48} height={48} alt="PaySplit" priority />
          <Link href="/" className={styles.close} aria-label="Close and return home">
            <Image src="/auth/close.svg" width={24} height={24} alt="" />
          </Link>
          <div>
            <h1 id="auth-title">{details.title}</h1>
            <p>{publicPreview ? "Account access will open when the PaySplit backend is connected."
              : mode === "verify-email" && email ? `We've sent a code to ${email}` : details.description}</p>
          </div>
        </header>

        <form method="post" onSubmit={submit}>
          <fieldset className={`${styles.fields} ${needsCode ? styles.verification : ""}`} disabled={publicPreview}>
            {mode === "sign-up" && (
              <div className={styles.nameFields}>
                <Field label="First Name" name="firstName" placeholder="Enter first name" autoComplete="given-name" required maxLength={100} />
                <Field label="Last Name" name="lastName" placeholder="Enter last name" autoComplete="family-name" required maxLength={100} />
              </div>
            )}

            {(!needsCode || !email) && (
              <Field label="Email" type="email" name="email" autoComplete="email" placeholder="Enter your email" required maxLength={254} />
            )}

            {needsCode && <CodeField />}

            {mode === "sign-in" && (
              <>
                <PasswordField label="Password" id="password" name="password" autoComplete="current-password" placeholder="******" required maxLength={72} />
                <div className={styles.options}>
                  <label><input type="checkbox" name="remember" /> Remember for 30 days</label>
                  <Link href="/forgot-password">Forgot password</Link>
                </div>
              </>
            )}

            {(mode === "sign-up" || mode === "reset-password") && (
              <>
                <PasswordField label="Password" id="password" name="password" autoComplete="new-password" placeholder="Enter password" hint="Use at least 8 characters." required minLength={8} maxLength={72} />
                <PasswordField label="Confirm password" id="confirm-password" name="confirmPassword" autoComplete="new-password" placeholder="Confirm your password" required minLength={8} maxLength={72} />
              </>
            )}

            {needsCode && (
              <p className={styles.resend}>
                Didn’t get a code?{" "}
                <button type="button" disabled={pending} onClick={(event) => void resend(event.currentTarget.form)}>Click to resend.</button>
              </p>
            )}

            {feedback && <p role={failed ? "alert" : "status"} className={failed ? styles.error : styles.hint}>{feedback}</p>}
          </fieldset>

          {!needsCode && (
            <Image className={styles.divider} src="/auth/divider.svg" width={540} height={25} alt="" />
          )}
          <div className={`${styles.actions} ${needsCode ? styles.codeActions : ""}`}>
            <button className={styles.submit} disabled={pending || publicPreview}>{pending ? "Please wait…" : details.action}</button>
            {"footer" in details && (
              <p>{details.footer} <Link href={details.href}>{details.link}</Link></p>
            )}
          </div>
        </form>
      </section>
    </main>
  );
}
