"use client";

import type { SandboxLedger } from "@paysplit/contracts/monnify-sandbox";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState } from "react";

import { listBeneficiaries } from "@/lib/api/beneficiaries";
import { ApiRequestError } from "@/lib/api/client";
import {
  getSandboxOverview, linkSandboxAccount, simulateSandboxDeposit, simulateSandboxDisbursement,
} from "@/lib/api/monnify-sandbox";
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
                <strong>{incoming ? "Simulated deposit" : `Simulated disbursement to ${movement.beneficiaryName}`}</strong>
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

export function SandboxWorkspace({ mode }: { mode: "admin" | "disbursement" }) {
  const isAdminPage = mode === "admin";
  const router = useRouter();
  const [state, setState] = useState<SandboxPageState>({ status: "loading" });
  const [reference, setReference] = useState("");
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
        if (!summary.isAdmin) {
          setState({ status: "unavailable" });
          return;
        }
        const beneficiaries = !isAdminPage && summary.ledger ? await listBeneficiaries(signal) : [];
        if (!signal.aborted) setState({ status: "ready", ledger: summary.ledger, beneficiaries });
      } catch (failure) {
        if (signal.aborted) return;
        if (failure instanceof ApiRequestError && failure.status === 401) router.replace("/sign-in");
        else setState({ status: "error", message: "Could not load the sandbox. Refresh to try again." });
      }
    }

    void load();
    return () => request.abort();
  }, [isAdminPage, router]);

  const ledger = state.status === "ready" ? state.ledger : null;
  const beneficiaries = state.status === "ready" ? state.beneficiaries : [];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state.status !== "ready" || processing.current) return;
    processing.current = true;
    setPending(true);
    setError("");
    setNotice("");

    try {
      let updated: SandboxLedger;
      if (!ledger && isAdminPage) {
        updated = await linkSandboxAccount({ reference });
        setNotice("Monnify sandbox account linked.");
      } else {
        let amountMinor: number | null;
        try {
          amountMinor = parseNairaInput(amount);
        } catch {
          throw new Error("Enter a positive amount in naira with up to two decimal places.");
        }
        if (!amountMinor) throw new Error("Enter an amount.");

        const key = `${amountMinor}:${beneficiaryId}`;
        if (attempt.current?.key !== key) attempt.current = { key, id: crypto.randomUUID() };
        const { id } = attempt.current;
        updated = isAdminPage
          ? await simulateSandboxDeposit({ id, amountMinor })
          : await simulateSandboxDisbursement({ id, amountMinor, beneficiaryId });
        attempt.current = null;
        setAmount("");
        setNotice(isAdminPage ? "Simulated deposit recorded." : "Simulated disbursement recorded and balance debited.");
      }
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
          <h1>{isAdminPage ? "Deposit console" : "Disbursements"}</h1>
          <p>{isAdminPage
            ? "Add simulated deposits to your linked salary account."
            : "Send a simulated payment to a saved beneficiary from your test salary balance."}</p>
        </header>

        {state.status === "loading" && <p role="status">Loading sandbox…</p>}
        {state.status === "unavailable" && <p role="alert">This sandbox is available to the configured local PaySplit admin.</p>}
        {state.status === "error" && <p role="alert">{state.message}</p>}
        {state.status === "ready" && (
          <>
            {!ledger && !isAdminPage && <p>Link your Monnify account in the <Link href="/admin">deposit console</Link>.</p>}
            {(ledger || isAdminPage) && (
              <div className={styles.grid}>
                {ledger && (
                  <section className={styles.balance} aria-labelledby="sandbox-balance">
                    <h2 id="sandbox-balance">Available test balance</h2>
                    <strong aria-live="polite">{formatNaira(ledger.balanceMinor)}</strong>
                    <p>{ledger.account.bankName} · •••• {ledger.account.accountLastFour}</p>
                    <code>{ledger.account.reference}</code>
                  </section>
                )}
                <form onSubmit={submit} className={styles.form}>
                  <h2>{!ledger ? "Link a reserved account" : isAdminPage ? "Simulate a deposit" : "Simulate a disbursement"}</h2>
                  {!ledger ? (
                    <label>Monnify account reference
                      <input value={reference} onChange={(event) => setReference(event.target.value)}
                        required maxLength={128} autoComplete="off" disabled={pending} />
                    </label>
                  ) : (
                    <>
                      {!isAdminPage && (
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
                      )}
                      <label>Amount (₦)
                        <input value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0.00"
                          required inputMode="decimal" maxLength={18} autoComplete="off" disabled={pending} />
                      </label>
                    </>
                  )}
                  {ledger && !isAdminPage && beneficiaries.length === 0 && (
                    <p><Link href="/destinations">Add a beneficiary</Link> before simulating a disbursement.</p>
                  )}
                  <button disabled={pending || (!isAdminPage && beneficiaries.length === 0)} type="submit">
                    {pending ? "Saving…" : !ledger ? "Link account" : isAdminPage ? "Simulate deposit" : "Simulate disbursement"}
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
