"use client";

import type { ProfileOverview } from "@paysplit/contracts/profile";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import { ApiRequestError } from "@/lib/api/client";
import { getProfileOverview } from "@/lib/api/profile";
import type { AccountWorkspaceState } from "@/types/pages/account";

import { CustomerActions, CustomerActionsSkeleton } from "./customer-actions";
import { CustomerHeader } from "./customer-header";
import styles from "./account-workspace.module.css";

/**
 * The customer page frame. The header, title and page layout render at once; children receive the profile
 * as `null` until it arrives and show skeletons in its place, so content streams into a stable layout.
 */
export function AccountWorkspace({ title, current, action, children }: {
  title: string;
  current?: "/transactions";
  action?: ReactNode;
  children: (profile: ProfileOverview | null) => ReactNode;
}) {
  const router = useRouter();
  const [state, setState] = useState<AccountWorkspaceState>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    getProfileOverview(signal).then(
      (profile) => { if (!signal.aborted) setState({ status: "ready", profile }); },
      (error: unknown) => {
        if (signal.aborted) return;
        if (error instanceof ApiRequestError && [401, 403].includes(error.status)) {
          router.replace("/sign-in");
        } else {
          setState({ status: "error" });
        }
      },
    );

    return () => controller.abort();
  }, [router]);

  return (
    <div className={styles.screen}>
      <CustomerHeader current={current} actions={state.status === "ready"
        ? <CustomerActions account={state.profile.account} /> : <CustomerActionsSkeleton />} />
      <main className={styles.main}>
        <AccountTitleBar title={title} action={action} />
        {state.status === "error"
          ? <p className={styles.feedback} role="alert">Could not load your account. Refresh to try again.</p>
          : children(state.status === "ready" ? state.profile : null)}
      </main>
    </div>
  );
}

export function AccountTitleBar({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <header className={styles.titleBar}>
      <div>
        <h1>{title}</h1>
        <nav aria-label="Breadcrumb">
          <Link href="/dashboard">Dashboard</Link><span aria-hidden="true">/</span><span aria-current="page">{title}</span>
        </nav>
      </div>
      {action}
    </header>
  );
}
