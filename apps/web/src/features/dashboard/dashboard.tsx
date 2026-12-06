"use client";

import "@fontsource-variable/arimo";
import type { Wallet } from "@paysplit/contracts/wallets";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { CustomerActions } from "@/components/customer-actions";
import { CustomerHeader } from "@/components/customer-header";
import { OnboardingSummary } from "@/features/onboarding/onboarding-summary";
import { SetupChecklist } from "@/features/onboarding/setup-checklist";
import { PaydayCard } from "@/features/salary-preferences/payday-card";
import { WalletDialog } from "@/features/wallets/wallet-dialog";
import { ApiRequestError } from "@/lib/api/client";
import { getProfileOverview } from "@/lib/api/profile";
import { getSplitRules } from "@/lib/api/split-rules";
import { getWallets } from "@/lib/api/wallets";
import type { DashboardOverview, DashboardSession } from "@/types/pages/dashboard";

import { CashFlowChart, SalaryPartition } from "./dashboard-charts";
import { RecentActivity, WalletSummary } from "./dashboard-activity";
import styles from "./dashboard.module.css";

const lagosDate = new Intl.DateTimeFormat("en-NG", { dateStyle: "full", timeZone: "Africa/Lagos" });
const lagosHour = new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Africa/Lagos" });

export function Dashboard({ startChecklist = false }: { startChecklist?: boolean }) {
  const router = useRouter();
  const [session, setSession] = useState<DashboardSession>({ state: "loading" });
  const [data, setData] = useState<DashboardOverview>({ state: "loading" });
  const [createWallet, setCreateWallet] = useState(false);
  const [onboardingDialog, setOnboardingDialog] = useState<"summary" | "checklist" | null>(startChecklist ? "checklist" : null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const request = new AbortController();
    const { signal } = request;

    async function load() {
      try {
        const overview = await getProfileOverview(signal);
        if (signal.aborted) return;
        setSession({ state: "ready", overview });
      } catch (error) {
        if (signal.aborted) return;
        if (error instanceof ApiRequestError && [401, 403].includes(error.status)) router.replace("/sign-in");
        else setSession({ state: "error", message: "Could not load your account. Refresh to try again." });
        return;
      }

      try {
        const [wallets, splits] = await Promise.all([getWallets(signal), getSplitRules(signal)]);
        if (!signal.aborted) setData({ state: "ready", wallets, splits });
      } catch (error) {
        if (signal.aborted) return;
        if (error instanceof ApiRequestError && [401, 403].includes(error.status)) router.replace("/sign-in");
        else setData({ state: "error" });
      }
    }

    void load();
    return () => request.abort();
  }, [router]);

  function onWalletSaved(wallet: Wallet, startRule: boolean) {
    setData((current) => current.state === "ready"
      ? { ...current, wallets: [wallet, ...current.wallets.filter((item) => item.id !== wallet.id)] }
      : current);
    setNotice("Wallet created.");
    setCreateWallet(false);
    if (startRule) router.push(`/split-rules/wallets/${wallet.id}`);
  }

  const overview = session.state === "ready" ? session.overview : null;
  const wallets = data.state === "ready" ? data.wallets : [];
  const draftRules = data.state === "ready" ? data.splits.rules.length + data.splits.beneficiaryRules.length : null;
  const now = new Date();
  const hour = Number(lagosHour.format(now));
  const greeting = hour < 12 ? "Good Morning" : hour < 18 ? "Good Afternoon" : "Good Evening";

  return (
    <div className={styles.screen}>
      <CustomerHeader current="/dashboard" actions={overview && <CustomerActions account={overview.account} />} />
      <main>
        <header className={styles.hero}>
          <div className={styles.greeting}>
            <h1>{overview?.account.firstName ? `${greeting}, ${overview.account.firstName}!` : "Dashboard"}</h1>
            <time>{lagosDate.format(now)}</time>
          </div>
          <div className={styles.notification}>
            <div className={styles.notificationHeader}>
              <span><Image src="/dashboard/bell-white.svg" width={14} height={14} alt="" /> Notification</span>
              <button type="button" disabled={data.state !== "ready"} onClick={() => setOnboardingDialog("summary")}>
                View <Image src="/dashboard/arrow-blue.svg" width={18} height={18} alt="" />
              </button>
            </div>
            <p>{overview?.profile ? "Continue your identity verification to complete onboarding."
              : "Welcome to PaySplit. Your next step is to complete onboarding."}</p>
          </div>
          <div className={styles.heroActions}>
            <button className={styles.secondary} type="button" onClick={() => setOnboardingDialog("checklist")} disabled={data.state !== "ready"}>
              Setup Checklist
            </button>
            <button className={styles.primary} type="button" onClick={() => setCreateWallet(true)} disabled={data.state !== "ready"}>
              <Image src="/dashboard/create.svg" width={16} height={16} alt="" /> Create Wallet
            </button>
          </div>
        </header>

        {session.state === "loading" && <p className={styles.status} role="status">Loading your account…</p>}
        {session.state === "error" && <p className={styles.status} role="alert">{session.message}</p>}
        {overview && (
          <>
            <section className={styles.onboarding} aria-labelledby="dashboard-setup">
              <div className={styles.onboardingCopy}>
                <span className={styles.onboardingImage}>
                  <Image src="/onboarding/profile.png" width={64} height={64} alt="" />
                </span>
                <div>
                  <h2 id="dashboard-setup">Complete Onboarding</h2>
                  <p>Verify your account to prepare for salary deposits and splits.</p>
                </div>
              </div>
              <button type="button" className={styles.primary} disabled={data.state !== "ready"} onClick={() => setOnboardingDialog("summary")}>
                Complete Onboarding <Image src="/landing/start-arrow.svg" width={16} height={16} alt="" />
              </button>
            </section>

            <div className={styles.overview}>
              <section className={styles.balance} aria-labelledby="salary-balance">
                <h2 id="salary-balance">Salary Account Balance</h2>
                <strong>₦0.00</strong>
                <p>Salary account pending <Link href="/settings#salary-account">View Account Details</Link></p>
              </section>
              <section className={styles.stat} aria-labelledby="split-allocation">
                <h2 id="split-allocation"><Link href="/split-rules">Split Allocation
                  <Image src="/dashboard/arrow.svg" width={24} height={24} alt="" /></Link></h2>
                <strong>₦0.00</strong>
                <p>{draftRules === null ? "Draft rules unavailable" : draftRules === 1 ? "1 draft rule" : `${draftRules} draft rules`}</p>
              </section>
              <section className={styles.stat} aria-labelledby="wallet-total">
                <h2 id="wallet-total"><Link href="/destinations">Total in Wallets
                  <Image src="/dashboard/arrow.svg" width={24} height={24} alt="" /></Link></h2>
                <strong>₦0.00</strong>
                <p>{data.state === "ready" ? `${wallets.length} ${wallets.length === 1 ? "Wallet" : "Wallets"}` : "Wallets unavailable"}</p>
              </section>
              <PaydayCard location="dashboard" />
            </div>
            {data.state === "error" && <p className={styles.status} role="alert">Could not load Wallets or Split Rules. Refresh to try again.</p>}
            {notice && <p className={styles.status} role="status">{notice}</p>}

            <div className={styles.insights}>
              <CashFlowChart now={now} />
              <SalaryPartition />
              <RecentActivity />
              <WalletSummary wallets={wallets} loading={data.state === "loading"} unavailable={data.state === "error"}
                create={() => setCreateWallet(true)} />
            </div>
          </>
        )}
      </main>
      {createWallet && (
        <WalletDialog onClose={() => setCreateWallet(false)} onSaved={onWalletSaved}
          onSessionExpired={() => router.replace("/sign-in")} />
      )}
      {onboardingDialog === "summary" && (
        <OnboardingSummary onClose={() => setOnboardingDialog(null)} openChecklist={() => setOnboardingDialog("checklist")} />
      )}
      {onboardingDialog === "checklist" && data.state === "ready" && (
        <SetupChecklist walletCount={wallets.length} beneficiaryCount={data.splits.beneficiaries.length}
          ruleCount={draftRules ?? 0} onClose={() => {
            setOnboardingDialog(null);
            if (startChecklist) router.replace("/dashboard");
          }} />
      )}
    </div>
  );
}
