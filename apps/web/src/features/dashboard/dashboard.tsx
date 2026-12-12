"use client";

import "@fontsource-variable/arimo";
import type { Wallet } from "@paysplit/contracts/wallets";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { CustomerActions, CustomerActionsSkeleton } from "@/components/customer-actions";
import { CustomerHeader } from "@/components/customer-header";
import { LoadingStatus, Skeleton } from "@/components/skeleton";
import { useSandboxInsights } from "@/features/monnify-sandbox/use-sandbox-insights";
import { OnboardingSummary } from "@/features/onboarding/onboarding-summary";
import { SetupChecklist } from "@/features/onboarding/setup-checklist";
import { useIdentityProgress } from "@/features/onboarding/use-identity-progress";
import { PaydayCard } from "@/features/salary-preferences/payday-card";
import { WalletDialog } from "@/features/wallets/wallet-dialog";
import { ApiRequestError } from "@/lib/api/client";
import { getProfileOverview } from "@/lib/api/profile";
import { getSplitRules } from "@/lib/api/split-rules";
import { getWallets } from "@/lib/api/wallets";
import { formatNaira } from "@/lib/money/naira";
import { useNow } from "@/lib/use-now";
import type { DashboardOverview, DashboardSession } from "@/types/pages/dashboard";

import { CashFlowChart, SalaryPartition } from "./dashboard-charts";
import { RecentActivity, WalletSummary } from "./dashboard-activity";
import styles from "./dashboard.module.css";
import { SalaryBalance } from "./salary-balance";

const lagosDate = new Intl.DateTimeFormat("en-NG", { dateStyle: "full", timeZone: "Africa/Lagos" });
const lagosHour = new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Africa/Lagos" });

export function Dashboard() {
  const router = useRouter();
  const [session, setSession] = useState<DashboardSession>({ state: "loading" });
  const [data, setData] = useState<DashboardOverview>({ state: "loading" });
  const [createWallet, setCreateWallet] = useState(false);
  const [onboardingDialog, setOnboardingDialog] = useState<"summary" | "checklist" | null>(null);
  const [startChecklist, setStartChecklist] = useState(false);
  const [identityRefresh, setIdentityRefresh] = useState(0);
  const [notice, setNotice] = useState("");
  const sandbox = useSandboxInsights();
  const financialSummary = sandbox.status === "ready" ? sandbox.insights.summary : undefined;
  const overview = session.state === "ready" ? session.overview : null;
  const identity = useIdentityProgress(overview?.account.id, identityRefresh);
  const kycComplete = identity.status === "ready" && identity.progress.stage === "complete";

  useEffect(() => {
    // `?setup=1` opens the setup checklist once Wallets and rules have loaded.
    if (new URLSearchParams(window.location.search).get("setup") !== "1") return;
    setStartChecklist(true);
    setOnboardingDialog("checklist");
  }, []);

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

  function openOnboardingSummary() {
    setIdentityRefresh((revision) => revision + 1);
    setOnboardingDialog("summary");
  }

  const wallets = data.state === "ready" ? data.wallets : [];
  const savedRuleCount = data.state === "ready" ? data.splits.rules.length + data.splits.beneficiaryRules.length : null;
  // Setup is done once there is somewhere to send money (a Wallet or a Beneficiary) and a rule that sends it.
  const setupComplete = data.state === "ready"
    && wallets.length + data.splits.beneficiaries.length > 0 && (savedRuleCount ?? 0) > 0;
  const onboardingDescription = setupComplete ? "Your account is set up and your split rules are active."
    : kycComplete ? "Your sandbox identity checks are complete. Open the setup checklist to continue."
    : "Prepare your account for salary deposits and splits.";
  const amountFallback = sandbox.status === "loading" ? <Skeleton width={150} height="0.9em" /> : "—";
  const now = useNow();
  const hour = now ? Number(lagosHour.format(now)) : null;
  const greeting = hour === null ? null : hour < 12 ? "Good Morning" : hour < 18 ? "Good Afternoon" : "Good Evening";

  return (
    <div className={styles.screen}>
      <CustomerHeader current="/dashboard" actions={overview ? <CustomerActions account={overview.account} /> : <CustomerActionsSkeleton />} />
      <main>
        <header className={styles.hero}>
          <div className={styles.greeting}>
            <h1>{!overview || !greeting ? <Skeleton tone="dark" width={360} height="0.9em" />
              : overview.account.firstName ? `${greeting}, ${overview.account.firstName}!` : "Dashboard"}</h1>
            <time>{now ? lagosDate.format(now) : <Skeleton tone="dark" width={200} height={16} />}</time>
          </div>
          <div className={styles.notification}>
            <div className={styles.notificationHeader}>
              <span><Image src="/dashboard/bell-white.svg" width={14} height={14} alt="" /> Notification</span>
              <button type="button" disabled={data.state !== "ready"} onClick={openOnboardingSummary}>
                View <Image src="/dashboard/arrow-blue.svg" width={18} height={18} alt="" />
              </button>
            </div>
            <p>{data.state === "loading" ? <>
              <Skeleton tone="dark" width="90%" height={18} /><br /><Skeleton tone="dark" width="60%" height={18} />
            </> : onboardingDescription}</p>
          </div>
          <div className={styles.heroActions}>
            {data.state === "ready" && !setupComplete && (
              <button className={styles.secondary} type="button" onClick={() => setOnboardingDialog("checklist")} disabled={data.state !== "ready"}>
                Setup Checklist
              </button>
            )}
            <Link className={`${styles.secondary} ${styles.export}`} href="/transactions">
              Export <Image src="/account/export-white.svg" width={18} height={18} alt="" />
            </Link>
            <button className={styles.primary} type="button" onClick={() => setCreateWallet(true)} disabled={data.state !== "ready"}>
              <Image src="/dashboard/create.svg" width={16} height={16} alt="" /> Create Wallet
            </button>
          </div>
        </header>

        {session.state === "loading" && <LoadingStatus label="Loading your account…" />}
        {session.state === "error" && <p className={styles.status} role="alert">{session.message}</p>}
        {session.state !== "error" && (
          <>
            {data.state === "ready" && !setupComplete && <section className={styles.onboarding} aria-labelledby="dashboard-setup">
              <div className={styles.onboardingCopy}>
                <span className={styles.onboardingImage}>
                  <Image src="/onboarding/profile.png" width={64} height={64} alt="" />
                </span>
                <div>
                  <h2 id="dashboard-setup">Complete Onboarding</h2>
                  <p>{onboardingDescription}</p>
                </div>
              </div>
              <button type="button" className={styles.primary} disabled={data.state !== "ready"} onClick={openOnboardingSummary}>
                {kycComplete ? "View Onboarding Progress" : "Complete Onboarding"}
                <Image src="/landing/start-arrow.svg" width={16} height={16} alt="" />
              </button>
            </section>}

            <div className={styles.overview}>
              <SalaryBalance state={sandbox} />
              <section className={styles.stat} aria-labelledby="split-allocation">
                <h2 id="split-allocation"><Link href="/split-rules">Split Allocation
                  <Image src="/dashboard/arrow.svg" width={24} height={24} alt="" /></Link></h2>
                <strong>{financialSummary === undefined ? amountFallback : formatNaira(financialSummary?.splitAllocatedMinor ?? 0)}</strong>
                <p>{data.state === "loading" ? <Skeleton width={90} height={14} />
                  : savedRuleCount === null ? "Split rules unavailable" : savedRuleCount === 1 ? "1 split rule" : `${savedRuleCount} split rules`}</p>
              </section>
              <section className={styles.stat} aria-labelledby="wallet-total">
                <h2 id="wallet-total"><Link href="/destinations">Total in Wallets
                  <Image src="/dashboard/arrow.svg" width={24} height={24} alt="" /></Link></h2>
                <strong>{financialSummary === undefined ? amountFallback : formatNaira(financialSummary?.walletMinor ?? 0)}</strong>
                <p>{data.state === "ready" ? `${wallets.length} ${wallets.length === 1 ? "Wallet" : "Wallets"}`
                  : data.state === "loading" ? <Skeleton width={70} height={14} /> : "Wallets unavailable"}</p>
              </section>
              <PaydayCard location="dashboard" />
            </div>
            {data.state === "error" && <p className={styles.status} role="alert">Could not load Wallets or Split Rules. Refresh to try again.</p>}
            {sandbox.status === "error" && <p className={styles.status} role="alert">Could not load sandbox balances and activity. Refresh to try again.</p>}
            {notice && <p className={styles.status} role="status">{notice}</p>}

            <div className={styles.insights}>
              <CashFlowChart now={now} summary={financialSummary} loading={sandbox.status === "loading"} />
              <SalaryPartition summary={financialSummary} loading={sandbox.status === "loading"} />
              <RecentActivity state={sandbox} />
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
        <OnboardingSummary identity={identity} onClose={() => setOnboardingDialog(null)}
          openChecklist={() => setOnboardingDialog("checklist")} />
      )}
      {onboardingDialog === "checklist" && data.state === "ready" && (
        <SetupChecklist walletCount={wallets.length} beneficiaryCount={data.splits.beneficiaries.length}
          ruleCount={savedRuleCount ?? 0} onClose={() => {
            setOnboardingDialog(null);
            if (startChecklist) {
              setStartChecklist(false);
              router.replace("/dashboard");
            }
          }} />
      )}
    </div>
  );
}
