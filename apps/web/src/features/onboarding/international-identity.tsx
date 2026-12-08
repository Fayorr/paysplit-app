"use client";

import type { InternationalVerification } from "@paysplit/contracts/identity-verification";
import Link from "next/link";
import { useEffect, useState, type RefObject } from "react";

import { getInternationalVerification, startInternationalVerification } from "@/lib/api/identity-verification";

import styles from "./onboarding.module.css";

const statusMessages = {
  not_started: "Ready to start.",
  pending: "Verification is in progress. Continue your session in Didit.",
  in_review: "Didit is reviewing your sandbox submission.",
  approved: "Didit approved your sandbox identity, liveness, and face match checks.",
  rejected: "Didit declined this sandbox submission. You can start a new session.",
  expired: "This sandbox session has expired. Start a new session to continue.",
} satisfies Record<InternationalVerification["status"], string>;

export function InternationalIdentity({ heading, edit }: {
  heading: RefObject<HTMLHeadingElement | null>;
  edit: () => void;
}) {
  const [verification, setVerification] = useState<InternationalVerification | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const request = new AbortController();
    getInternationalVerification(request.signal).then(
      (result) => { if (!request.signal.aborted) setVerification(result); },
      () => { if (!request.signal.aborted) setError("Could not load verification status. Refresh to try again."); },
    );
    return () => request.abort();
  }, []);

  async function checkStatus() {
    setBusy(true);
    setError("");
    try {
      setVerification(await getInternationalVerification());
    } catch {
      setError("Could not refresh your verification status. Try again shortly.");
    } finally {
      setBusy(false);
    }
  }

  async function start() {
    setBusy(true);
    setError("");
    try {
      const result = await startInternationalVerification();
      setVerification(result);
      if (result.url) window.location.assign(result.url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not start Didit verification.");
    } finally {
      setBusy(false);
    }
  }

  const canStart = verification?.available &&
    (verification.status === "not_started" || verification.status === "rejected" || verification.status === "expired");

  return (
    <section className={styles.panel} aria-labelledby="identity-title">
      <div className={styles.content}>
        <div className={styles.intro}>
          <h2 id="identity-title" ref={heading} tabIndex={-1}>International Identity Verification</h2>
          <p>Use Didit to check an identity document and complete a selfie liveness check.</p>
        </div>
        <p className={styles.verificationNotice}>Sandbox mode. Use Didit’s sample documents and test data.</p>
        {!verification && !error && <p role="status">Loading verification status…</p>}
        {verification && <p role="status">
          {verification.available ? statusMessages[verification.status] : "Didit sandbox verification is not configured."}
        </p>}
        {error && <p className={styles.error} role="alert">{error}</p>}
      </div>
      <div className={styles.identityActions}>
        {canStart && (
          <button type="button" className={styles.action} disabled={busy} onClick={() => void start()}>
            {busy ? "Please wait…" : "Start with Didit"}
          </button>
        )}
        {verification?.url && <a className={styles.action} href={verification.url}>Continue with Didit</a>}
        <div>
          <button type="button" onClick={edit}>Edit profile details</button>
          {(verification?.available || error) && (
            <button type="button" disabled={busy} onClick={() => void checkStatus()}>Refresh status</button>
          )}
          <Link href="/dashboard">Back to dashboard</Link>
        </div>
      </div>
    </section>
  );
}
