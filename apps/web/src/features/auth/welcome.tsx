"use client";

import type { Account } from "@paysplit/contracts/auth";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { authRequest } from "@/lib/api/auth";
import { ApiRequestError } from "@/lib/api/client";

import { AuthDialog } from "./auth-dialog";
import styles from "./auth.module.css";
import welcome from "./welcome.module.css";

const steps = [
  { title: "Profile & Identity Verification", description: "Biometric liveness" },
  { title: "Setup Checklist", description: "Income, Wallets & rules" },
];
const angles = [0, 52.61, 105.22, 157.84, -149.55, -96.94, -44.33];

export function Welcome() {
  const router = useRouter();
  const [account, setAccount] = useState<Account>();
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    authRequest<Account>("session", { signal: controller.signal }).then(setAccount, (error: unknown) => {
      if (controller.signal.aborted) return;
      if (error instanceof ApiRequestError && [401, 403, 404].includes(error.status)) {
        router.replace("/sign-in");
      } else {
        setError(true);
      }
    });

    return () => controller.abort();
  }, [router]);

  if (!account) {
    return (
      <AuthDialog mode="welcome" closeHref="/dashboard">
        <header className={styles.header}>
          <h1 id="auth-title">Welcome to PaySplit</h1>
          {error ? <p role="alert">Could not load your account. Refresh to try again.</p>
            : <p role="status">Loading your account…</p>}
        </header>
      </AuthDialog>
    );
  }

  return (
    <AuthDialog mode="welcome" closeHref="/dashboard">
      <div className={welcome.art} aria-hidden="true">
        {angles.map((angle, index) => (
          <span className={welcome.ray} key={angle} style={{ transform: `rotate(${angle}deg)` }}>
            <Image src={`/auth/welcome-ray-${index + 1}.svg`} width={248.295} height={176.584} alt="" />
          </span>
        ))}
        <div className={welcome.badge}>
          <Image src="/auth/welcome-check.svg" width={79.9922} height={60.1521} alt="" />
        </div>
      </div>
      <header className={`${styles.header} ${welcome.header}`}>
        <div>
          <h1 id="auth-title">{account.firstName ? `Welcome to PaySplit, ${account.firstName}` : "Welcome to PaySplit"}</h1>
          <p>Your email is verified. Let’s personalise your profile and get your account ready to set up salary partitions.</p>
        </div>
        <ol className={welcome.steps}>
          {steps.map(({ title, description }, index) => (
            <li key={title}>
              <span className={welcome.step}>
                <Image src="/auth/welcome-star.svg" width={13.3148} height={12.6631} alt="" />
                Step {index + 1}
              </span>
              <h2>{title}</h2>
              <p>{description}</p>
            </li>
          ))}
        </ol>
      </header>
      <Image className={styles.divider} src="/auth/welcome-divider.svg" width={803} height={25} alt="" />
      <div className={welcome.actions}>
        <Link className={styles.secondary} href="/dashboard" replace>Go to Dashboard</Link>
        <Link className={styles.submit} href="/onboarding" replace>Continue to KYC</Link>
      </div>
    </AuthDialog>
  );
}
