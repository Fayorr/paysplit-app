"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";

import { FormDialog, FormDialogActions } from "@/components/forms/form-dialog";
import { PaydayCard } from "@/features/salary-preferences/payday-card";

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
  const dialog = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState(0);
  const current = steps[step];

  return (
    <FormDialog dialog={dialog} title="Configure your Salary Partitions"
      description="Prepare your payday, Wallets, Beneficiaries and split rules." busy={false} onClose={onClose}>
      <ol className={styles.track} aria-label="Setup steps">
        {steps.map(({ label, subtitle, icon }, index) => (
          <li key={label} data-reached={index <= step}>
            <button type="button" aria-current={index === step ? "step" : undefined} onClick={() => setStep(index)}>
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
            <div className={styles.income}>
              <label>Employer<input type="text" disabled placeholder="Available with payroll setup" /></label>
              <label>Monthly Salary Amount<input type="text" disabled placeholder="₦ —" /></label>
            </div>
            <PaydayCard location="setup" />
          </>
        )}
        {step === 1 && <ChecklistLink count={walletCount} noun="Wallet" href="/destinations" action="Manage Wallets"
          description="Set up a separate Wallet for each savings goal or recurring cost." />}
        {step === 2 && <ChecklistLink count={beneficiaryCount} noun="Beneficiary" plural="Beneficiaries"
          href="/destinations/beneficiaries" action="Manage Beneficiaries"
          description="Add a verified bank recipient for a future salary split." />}
        {step === 3 && <ChecklistLink count={ruleCount} noun="draft rule" href="/split-rules" action="Manage Split Rules"
          description="Choose a fixed amount or percentage and preview how the split will be allocated." />}
      </div>
      <FormDialogActions>
        <button type="button" className={styles.secondary} onClick={() => {
          if (step === 0) dialog.current?.close();
          else setStep(step - 1);
        }}>{step === 0 ? "Close" : "Go Back"}</button>
        <button type="button" className={styles.primary} onClick={() => {
          if (step === steps.length - 1) dialog.current?.close();
          else setStep(step + 1);
        }}>{step === steps.length - 1 ? "Return to Dashboard" : "Next"}</button>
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
