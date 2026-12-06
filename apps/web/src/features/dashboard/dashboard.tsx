"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { PaydayCard } from "@/features/salary-preferences/payday-card";
import { authRequest } from "@/lib/api/auth";
import { ApiRequestError } from "@/lib/api/client";
import { getProfileOverview } from "@/lib/api/profile";
import type { DashboardSession } from "@/types/pages/dashboard";

export function Dashboard() {
  const router = useRouter();
  const [session, setSession] = useState<DashboardSession>({ state: "loading" });
  const [signOutError, setSignOutError] = useState("");
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    getProfileOverview(controller.signal).then(
      (overview) => setSession({ state: "ready", overview }),
      (error: unknown) => {
        if (controller.signal.aborted) return;

        if (error instanceof ApiRequestError && [401, 403].includes(error.status)) {
          router.replace("/sign-in");
        } else {
          setSession({ state: "error", message: "Could not load your account. Refresh to try again." });
        }
      },
    );

    return () => controller.abort();
  }, [router]);

  async function signOut() {
    setSigningOut(true);
    setSignOutError("");

    try {
      await authRequest<void>("sign-out", { method: "POST" });
      router.replace("/sign-in");
    } catch {
      setSignOutError("Could not sign out. Try again.");
      setSigningOut(false);
    }
  }

  return (
    <>
      <header className="site-header">
        <span className="site-brand">
          <Image src="/auth/auth-mark.svg" alt="" width={30} height={30} />
          PaySplit
        </span>
        {session.state === "ready" && (
          <nav className="account-actions" aria-label="Account">
            <Link className="site-action" href="/destinations">Destinations</Link>
            <Link className="site-action" href="/split-rules">Split Rules</Link>
            <button className="site-action" type="button" disabled={signingOut} onClick={() => void signOut()}>
              {signingOut ? "Signing out…" : "Sign out"}
            </button>
          </nav>
        )}
      </header>

      <main className="account-home">
        {session.state === "loading" && <p role="status">Loading your account…</p>}
        {session.state === "error" && <p role="alert">{session.message}</p>}
        {session.state === "ready" && (
          <>
            <h1>{session.overview.account.firstName ? `Welcome, ${session.overview.account.firstName}` : "Welcome to PaySplit"}</h1>
            <div className="dashboard-panels">
              <section className="account-verification" aria-label="Account verification">
                <p>Email verified</p>
                <h2>Identity verification required</h2>
                <p>Verify your identity before receiving salary or activating split rules.</p>
                <Link className="site-action" href="/onboarding">
                  {session.overview.profile ? "Continue verification" : "Complete profile"}
                </Link>
              </section>
              <PaydayCard location="dashboard" />
            </div>
          </>
        )}
        {signOutError && <p role="alert">{signOutError}</p>}
      </main>
    </>
  );
}
