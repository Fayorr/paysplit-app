"use client";

import { salaryIncomeSchema, type SalaryIncome } from "@paysplit/contracts/salary-preferences";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

import { FormDialog, FormDialogActions } from "@/components/forms/form-dialog";
import { PaydayCard } from "@/features/salary-preferences/payday-card";
import { ApiRequestError } from "@/lib/api/client";
import { getSalaryIncome, saveSalaryIncome } from "@/lib/api/salary-preferences";
import { formatNairaInput, parseNairaInput } from "@/lib/money/naira";

import styles from "./setup-checklist.module.css";

const steps = [
  { label: "Income", subtitle: "Salary Info", icon: "income", title: "Salary Income Source" },
  { label: "Wallets", subtitle: "Savings Pocket", icon: "wallet", title: "Create First Wallet" },
  { label: "Recipients", subtitle: "Beneficiary", icon: "recipient", title: "Create First Recipient / Beneficiary" },
  { label: "Rules", subtitle: "Split Strategy", icon: "rule", title: "Create First Split Rule" },
] as const;

export function SetupChecklist({ walletCount, beneficiaryCount, ruleCount, onClose }: {
  walletCount: number;
  beneficiaryCount: number;
  ruleCount: number;
  onClose: () => void;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const incomeFormId = useId();
  const [step, setStep] = useState(0);
  const [income, setIncome] = useState<SalaryIncome | null>(null);
  const [employer, setEmployer] = useState("");
  const [amount, setAmount] = useState("");
  const [saving, setSaving] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [error, setError] = useState("");
  const current = steps[step];

  function showIncome(value: SalaryIncome) {
    setIncome(value);
    setEmployer(value.employer ?? "");
    setAmount(value.monthlySalaryMinor === null ? "" : formatNairaInput(value.monthlySalaryMinor));
  }

  useEffect(() => {
    const request = new AbortController();
    getSalaryIncome(request.signal).then(
      (value) => { if (!request.signal.aborted) showIncome(value); },
      (failure: unknown) => {
        if (request.signal.aborted) return;
        if (failure instanceof ApiRequestError && [401, 403].includes(failure.status)) router.replace("/sign-in");
        else setLoadFailed(true);
      },
    );
    return () => request.abort();
  }, [loadAttempt, router]);

  async function goToStep(next: number) {
    if (saving || next === step) return;

    if (step === 0 && income) {
      let monthlySalaryMinor: number | null;
      try {
        monthlySalaryMinor = parseNairaInput(amount.trim().replace(/^₦\s*/, ""));
      } catch {
        setError("Enter a positive monthly salary in naira with up to two decimal places.");
        return;
      }

      const input = salaryIncomeSchema.safeParse({ employer: employer.trim() || null, monthlySalaryMinor });
      if (!input.success) {
        setError(input.error.issues[0]?.message ?? "Check your salary details.");
        return;
      }

      if (input.data.employer !== income.employer || input.data.monthlySalaryMinor !== income.monthlySalaryMinor) {
        setSaving(true);
        setError("");
        try {
          showIncome(await saveSalaryIncome(input.data));
        } catch (failure) {
          if (failure instanceof ApiRequestError && [401, 403].includes(failure.status)) router.replace("/sign-in");
          else setError("Could not save your salary details. Try again.");
          return;
        } finally {
          setSaving(false);
        }
      }
    }

    setError("");
    setStep(next);
  }

  return (
    <FormDialog dialog={dialog} title="Configure your Salary Partitions"
      description="Prepare your payday, Wallets, Beneficiaries and split rules." busy={saving} onClose={onClose}>
      <ol className={styles.track} aria-label="Setup steps">
        {steps.map(({ label, subtitle, icon }, index) => (
          <li key={label} data-reached={index <= step}>
            <button type="button" aria-current={index === step ? "step" : undefined}
              disabled={saving} onClick={() => void goToStep(index)}>
              <span>
                <Image src={`/onboarding/setup-${icon}${index > 0 && index <= step ? "-current" : ""}.svg`} width={24} height={24} alt="" />
              </span>
              {label}
              <small>{subtitle}</small>
            </button>
          </li>
        ))}
      </ol>
      <div className={styles.content} aria-live="polite">
        <h3>{current.title}</h3>
        {step === 0 && (
          <>
            <form id={incomeFormId} className={styles.income} onSubmit={(event) => {
              event.preventDefault();
              void goToStep(1);
            }}>
              <label>Employer
                <input type="text" value={employer} placeholder="Employer name" autoComplete="organization"
                  maxLength={160} disabled={!income || saving} onChange={(event) => {
                    setEmployer(event.target.value);
                    setError("");
                  }} />
              </label>
              <label>Monthly Salary Amount (₦)
                <input type="text" value={amount} placeholder="500,000.00" inputMode="decimal"
                  maxLength={28} disabled={!income || saving} onChange={(event) => {
                    setAmount(event.target.value);
                    setError("");
                  }} />
              </label>
            </form>
            {!income && !loadFailed && <p className={styles.incomeNotice} role="status">Loading salary details…</p>}
            {loadFailed && (
              <div className={styles.incomeRetry}>
                <p className={styles.incomeError} role="alert">Could not load your salary details.</p>
                <button className={styles.secondary} type="button" onClick={() => {
                  setLoadFailed(false);
                  setLoadAttempt((attempt) => attempt + 1);
                }}>Try again</button>
              </div>
            )}
            {error && <p className={styles.incomeError} role="alert">{error}</p>}
            <PaydayCard location="setup" />
          </>
        )}
        {step === 1 && <ChecklistLink count={walletCount} noun="Wallet" href="/destinations" action="Manage Wallets"
          description="Set up a separate Wallet for each savings goal or recurring cost." />}
        {step === 2 && <ChecklistLink count={beneficiaryCount} noun="Beneficiary" plural="Beneficiaries"
          href="/destinations/beneficiaries" action="Manage Beneficiaries"
          description="Add a verified bank recipient for a future salary split." />}
        {step === 3 && <ChecklistLink count={ruleCount} noun="split rule" href="/split-rules" action="Manage Split Rules"
          description="Choose a fixed amount or percentage and preview how the split will be allocated." />}
      </div>
      <FormDialogActions>
        <button type="button" className={styles.secondary} disabled={saving} onClick={() => {
          if (step === 0) dialog.current?.close();
          else void goToStep(step - 1);
        }}>{step === 0 ? "Close" : "Go Back"}</button>
        {step === 0 ? (
          <button type="submit" form={incomeFormId} className={styles.primary} disabled={saving}>
            {saving ? "Saving…" : "Next"}
          </button>
        ) : (
          <button type="button" className={styles.primary} onClick={() => {
            if (step === steps.length - 1) dialog.current?.close();
            else void goToStep(step + 1);
          }}>{step === steps.length - 1 ? "Return to Dashboard" : "Next"}</button>
        )}
      </FormDialogActions>
    </FormDialog>
  );
}

function ChecklistLink({ count, noun, plural = `${noun}s`, href, action, description }: {
  count: number;
  noun: string;
  plural?: string;
  href: string;
  action: string;
  description: string;
}) {
  return (
    <section className={styles.section}>
      <div><strong>{count} {count === 1 ? noun : plural}</strong><p>{description}</p></div>
      <Link href={href} className={styles.secondary}>{action}</Link>
    </section>
  );
}
