"use client";

import type { Account } from "@paysplit/contracts/auth";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { AuthRequestError, authRequest } from "@/lib/api/auth";
import type { DashboardSession } from "@/types/pages/dashboard";

export function Dashboard() {
  const router = useRouter();
  const [session, setSession] = useState<DashboardSession>({ state: "loading" });
  const [signOutError, setSignOutError] = useState("");
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    authRequest<Account>("session", { signal: controller.signal }).then(
      (account) => setSession({ state: "ready", account }),
      (error: unknown) => {
        if (controller.signal.aborted) return;

        if (error instanceof AuthRequestError && [401, 403].includes(error.status)) {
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
          <button className="site-action" type="button" disabled={signingOut} onClick={() => void signOut()}>
            {signingOut ? "Signing out…" : "Sign out"}
          </button>
        )}
      </header>

      <main className="account-home">
        {session.state === "loading" && <p role="status">Loading your account…</p>}
        {session.state === "error" && <p role="alert">{session.message}</p>}
        {session.state === "ready" && (
          <>
            <h1>{session.account.firstName ? `Welcome, ${session.account.firstName}` : "Welcome to PaySplit"}</h1>
            <section aria-label="Account verification">
              <p>Email verified</p>
              <h2>Identity verification required</h2>
              <p>Verify your identity before receiving salary or activating split rules.</p>
            </section>
          </>
        )}
        {signOutError && <p role="alert">{signOutError}</p>}
      </main>
    </>
  );
}
