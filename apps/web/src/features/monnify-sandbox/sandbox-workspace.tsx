"use client";

import type { SandboxLedger } from "@paysplit/contracts/monnify-sandbox";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState } from "react";

import { LoadingStatus, Skeleton } from "@/components/skeleton";
import { listBeneficiaries } from "@/lib/api/beneficiaries";
import { ApiRequestError } from "@/lib/api/client";
import { getSandboxOverview, simulateSandboxDisbursement } from "@/lib/api/monnify-sandbox";
import { formatNaira, parseNairaInput } from "@/lib/money/naira";
import type { SandboxPageState } from "@/types/pages/monnify-sandbox";

import styles from "./sandbox-workspace.module.css";

const dateFormat = new Intl.DateTimeFormat("en-NG", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos",
});

function Activity({ ledger }: { ledger: SandboxLedger }) {
  return (
    <section className={styles.activity} aria-labelledby="sandbox-activity">
      <h2 id="sandbox-activity">Sandbox activity</h2>
      {ledger.activity.length === 0 && <p>No simulated deposits or disbursements yet.</p>}
      <ul>
        {ledger.activity.map((movement) => {
          const incoming = movement.kind === "simulated_deposit";
          return (
            <li key={movement.id}>
              <div>
                <strong>{incoming ? "Simulated deposit" : movement.kind === "simulated_wallet_allocation"
                  ? `Simulated allocation to ${movement.walletName}` : `Simulated disbursement to ${movement.beneficiaryName}`}</strong>
                <time dateTime={movement.createdAt}>{dateFormat.format(new Date(movement.createdAt))}</time>
              </div>
              <span className={incoming ? styles.incoming : styles.outgoing}>
                {incoming ? "+" : "−"}{formatNaira(movement.amountMinor)}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function SandboxWorkspace() {
  const router = useRouter();
  const [state, setState] = useState<SandboxPageState>({ status: "loading" });
  const [amount, setAmount] = useState("");
  const [beneficiaryId, setBeneficiaryId] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const processing = useRef(false);
  const attempt = useRef<{ key: string; id: string } | null>(null);

  useEffect(() => {
    const request = new AbortController();
    const { signal } = request;

    async function load() {
      try {
        const summary = await getSandboxOverview(signal);
        if (signal.aborted) return;
        const beneficiaries = summary.ledger ? await listBeneficiaries(signal) : [];
        if (!signal.aborted) setState({ status: "ready", ledger: summary.ledger, beneficiaries });
      } catch (failure) {
        if (signal.aborted) return;
        if (failure instanceof ApiRequestError && failure.status === 401) router.replace("/sign-in");
        else setState({ status: "error", message: "Could not load the sandbox. Refresh to try again." });
      }
    }

    void load();
    return () => request.abort();
  }, [router]);

  const ledger = state.status === "ready" ? state.ledger : null;
  const beneficiaries = state.status === "ready" ? state.beneficiaries : [];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state.status !== "ready" || !ledger || processing.current) return;
    processing.current = true;
    setPending(true);
    setError("");
    setNotice("");

    try {
      let amountMinor: number | null;
      try {
        amountMinor = parseNairaInput(amount);
      } catch {
        throw new Error("Enter a positive amount in naira with up to two decimal places.");
      }
      if (!amountMinor) throw new Error("Enter an amount.");

      const key = `${amountMinor}:${beneficiaryId}`;
      if (attempt.current?.key !== key) attempt.current = { key, id: crypto.randomUUID() };
      const updated = await simulateSandboxDisbursement({ id: attempt.current.id, amountMinor, beneficiaryId });
      attempt.current = null;
      setAmount("");
      setNotice("Simulated disbursement recorded and balance debited.");
      setState({ ...state, ledger: updated });
    } catch (failure) {
      if (failure instanceof ApiRequestError && failure.status === 401) router.replace("/sign-in");
      else setError(failure instanceof Error ? failure.message : "Could not confirm the change.");
    } finally {
      processing.current = false;
      setPending(false);
    }
  }

  return (
    <div className={styles.screen}>
      <header className={styles.header}>
        <Link href="/dashboard" className={styles.brand}>
          <Image src="/wallets/brand.svg" width={28} height={28} alt="" /> PaySplit
        </Link>
        <Link href="/dashboard">Back to dashboard</Link>
      </header>
      <main className={styles.main}>
        <header className={styles.title}>
          <span>Monnify sandbox</span>
          <h1>Disbursements</h1>
          <p>Send a simulated payment to a saved beneficiary from your test salary balance.</p>
        </header>

        {state.status === "loading" && <>
          <LoadingStatus label="Loading sandbox…" />
          <div className={styles.grid} aria-hidden="true">
            <section className={styles.balance}>
              <h2>Available test balance</h2>
              <strong><Skeleton tone="dark" width={180} height="0.9em" /></strong>
              <p><Skeleton tone="dark" width={150} height={14} /></p>
              <Skeleton tone="dark" width={120} height={14} />
            </section>
            <div className={styles.form}>
              <h2>Simulate a disbursement</h2>
              <Skeleton block height={56} radius={8} />
              <Skeleton block height={56} radius={8} />
              <Skeleton width={170} height={36} radius={8} />
            </div>
          </div>
        </>}
        {state.status === "error" && <p role="alert">{state.message}</p>}
        {state.status === "ready" && (
          <>
            {!ledger && <p>Your sandbox salary account is pending setup by a PaySplit admin.</p>}
            {ledger && (
              <div className={styles.grid}>
                <section className={styles.balance} aria-labelledby="sandbox-balance">
                  <h2 id="sandbox-balance">Available test balance</h2>
                  <strong aria-live="polite">{formatNaira(ledger.balanceMinor)}</strong>
                  <p>{ledger.account.bankName} · •••• {ledger.account.accountLastFour}</p>
                  <code>{ledger.account.reference}</code>
                </section>
                <form onSubmit={submit} className={styles.form}>
                  <h2>Simulate a disbursement</h2>
                  <div className={styles.field}>
                    <label htmlFor="sandbox-beneficiary">Beneficiary</label>
                    <select id="sandbox-beneficiary" value={beneficiaryId} onChange={(event) => setBeneficiaryId(event.target.value)}
                      required disabled={pending || beneficiaries.length === 0}>
                      <option value="">Select a saved beneficiary</option>
                      {beneficiaries.map((beneficiary) => <option value={beneficiary.id} key={beneficiary.id}>
                        {beneficiary.name} · {beneficiary.bankName} •••• {beneficiary.accountLastFour}
                      </option>)}
                    </select>
                  </div>
                  <label>Amount (₦)
                    <input value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0.00"
                      required inputMode="decimal" maxLength={18} autoComplete="off" disabled={pending} />
                  </label>
                  {beneficiaries.length === 0 && (
                    <p><Link href="/destinations">Add a beneficiary</Link> before simulating a disbursement.</p>
                  )}
                  <button disabled={pending || beneficiaries.length === 0} type="submit">
                    {pending ? "Saving…" : "Simulate disbursement"}
                  </button>
                  {error && <p className={styles.error} role="alert">{error}</p>}
                  {notice && <p className={styles.incoming} role="status">{notice}</p>}
                </form>
              </div>
            )}
            {ledger && <Activity ledger={ledger} />}
          </>
        )}
      </main>
    </div>
  );
}
