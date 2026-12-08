"use client";

import {
  bankLookupSchema, beneficiaryCategories, paystackSandboxAccount, type BankLookup, type BankLookupResult, type Beneficiary,
} from "@paysplit/contracts/beneficiaries";
import Image from "next/image";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { FormDialog, FormDialogActions } from "@/components/forms/form-dialog";
import {
  createBeneficiary, listBanks, lookupBankAccount, updateBeneficiary,
} from "@/lib/api/beneficiaries";
import { ApiRequestError } from "@/lib/api/client";
import type { BankListState } from "@/types/pages/beneficiaries";

import styles from "./beneficiaries.module.css";

export function BeneficiaryDialog({ beneficiary, onClose, onSaved }: {
  beneficiary?: Beneficiary;
  onClose: () => void;
  onSaved: (beneficiary: Beneficiary, startRule: boolean) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useRef<string>(null);
  const [replaceBank, setReplaceBank] = useState(!beneficiary);
  const [bankList, setBankList] = useState<BankListState>({ status: "loading" });
  const [bankCode, setBankCode] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [lookup, setLookup] = useState<BankLookupResult | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [action, setAction] = useState<"lookup" | "save" | null>(null);
  const [error, setError] = useState("");
  const sampleBank = paystackSandboxAccount.bank;
  const sampleAvailable = bankList.status === "ready" && bankList.banks.some(
    (bank) => bank.code === sampleBank.code && bank.name === sampleBank.name,
  );

  useEffect(() => {
    if (!replaceBank) return;
    const request = new AbortController();
    listBanks(request.signal).then(
      (banks) => setBankList({ status: "ready", banks }),
      (reason: unknown) => {
        if (request.signal.aborted) return;
        setBankList({ status: "error", message: reason instanceof ApiRequestError
          ? reason.message : "Could not load supported banks." });
      },
    );
    return () => request.abort();
  }, [attempt, replaceBank]);

  function startBankChange() {
    setLookup(null);
    setBankCode("");
    setAccountNumber("");
    setError("");
    setBankList({ status: "loading" });
    setReplaceBank(true);
  }

  async function verify(candidate: BankLookup) {
    setLookup(null);
    const result = bankLookupSchema.safeParse(candidate);
    if (!result.success) {
      setError(result.error.issues[0].message);
      return;
    }
    setAction("lookup");
    setError("");
    try {
      setLookup(await lookupBankAccount(result.data));
    } catch (reason) {
      setError(reason instanceof ApiRequestError ? reason.message : "Could not check the account. Try again.");
    } finally {
      setAction(null);
    }
  }

  function verifySample() {
    const sample = { bankCode: sampleBank.code, accountNumber: paystackSandboxAccount.accountNumber };
    setBankCode(sample.bankCode);
    setAccountNumber(sample.accountNumber);
    void verify(sample);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const bankAccount = replaceBank && lookup ? { bankCode, accountNumber, confirmation: lookup.confirmation } : undefined;
    if (replaceBank && !bankAccount) {
      setError("Verify the bank account before saving.");
      return;
    }

    const form = new FormData(event.currentTarget);
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const startRule = submitter instanceof HTMLButtonElement && submitter.value === "create-rule";
    const settings = {
      name: String(form.get("name") ?? ""),
      category: String(form.get("category") ?? "") as Beneficiary["category"],
      narration: String(form.get("narration") ?? ""),
    };
    setAction("save");
    setError("");

    try {
      if (beneficiary) {
        onSaved(await updateBeneficiary(beneficiary.id, { ...settings, bankAccount }), false);
      } else if (bankAccount) {
        id.current ??= crypto.randomUUID();
        onSaved(await createBeneficiary({ ...settings, id: id.current, bankAccount }), startRule);
      }
      dialog.current?.close();
    } catch (reason) {
      if (reason instanceof ApiRequestError && reason.code === "BANK_CHECK_REQUIRED") setLookup(null);
      setError(reason instanceof ApiRequestError ? reason.message : "Could not save the Beneficiary. Try again.");
    } finally {
      setAction(null);
    }
  }

  const categoryField = (
    <label>Select Category
      <span className={styles.select}>
        <select name="category" defaultValue={beneficiary?.category ?? ""} required>
          <option value="" disabled>Select a category</option>
          {beneficiaryCategories.map((category) => <option key={category}>{category}</option>)}
        </select>
        <Image src="/onboarding/country.svg" width={24} height={24} alt="" />
      </span>
    </label>
  );

  return (
    <FormDialog dialog={dialog} title={beneficiary ? "Edit Beneficiary" : "Add Recipient/Beneficiary"}
      busy={action !== null} onClose={onClose}>
      <form method="post" onSubmit={(event) => void save(event)}>
        <fieldset className={styles.fields} disabled={action !== null}>
          {replaceBank ? (
            <>
              {bankList.status === "loading" && <p className={styles.full} role="status">Loading supported banks…</p>}
              {bankList.status === "error" && (
                <div className={styles.full}>
                  <p role="alert">{bankList.message}</p>
                  <button className={styles.secondary} type="button" onClick={() => {
                    setBankList({ status: "loading" });
                    setAttempt((previous) => previous + 1);
                  }}>Retry bank list</button>
                </div>
              )}
              <label className={styles.full}>Bank Name
                <span className={styles.select}>
                  <select name="bankCode" value={bankCode} disabled={bankList.status !== "ready"}
                    onChange={(event) => { setBankCode(event.target.value); setLookup(null); setError(""); }} required>
                    <option value="" disabled>Select a bank</option>
                    {bankList.status === "ready" && bankList.banks.map((bank) => (
                      <option key={bank.code} value={bank.code}>{bank.name}</option>
                    ))}
                  </select>
                  <Image src="/onboarding/country.svg" width={24} height={24} alt="" />
                </span>
              </label>
              <label>Account Number (10 Digits)
                <input name="accountNumber" inputMode="numeric" autoComplete="off" maxLength={10}
                  value={accountNumber}
                  onChange={(event) => { setAccountNumber(event.target.value); setLookup(null); setError(""); }}
                  pattern="[0-9]{10}" placeholder="10-digit account number" required />
              </label>
              {categoryField}
              <div className={`${styles.full} ${styles.bankConfirmation}`}>
                {lookup && <div role="status"><strong>{lookup.accountName}</strong><p>{lookup.bankName}</p></div>}
                <button className={styles.secondary} type="button" disabled={bankList.status !== "ready"}
                  onClick={() => void verify({ bankCode, accountNumber })}>
                  {action === "lookup" ? "Checking account…" : "Verify account"}
                </button>
                {sampleAvailable && !lookup && (
                  <button className={styles.secondary} type="button" onClick={verifySample}>Use Paystack test account</button>
                )}
                {beneficiary && <button className={styles.secondary} type="button" onClick={() => {
                  setReplaceBank(false);
                  setError("");
                }}>Keep current bank details</button>}
              </div>
            </>
          ) : (
            <>
              <div className={`${styles.full} ${styles.bankConfirmation}`}>
                <div><strong>{beneficiary?.accountName}</strong><p>{beneficiary?.bankName} · ••••••{beneficiary?.accountLastFour}</p></div>
                <button className={styles.secondary} type="button" onClick={startBankChange}>Change bank details</button>
              </div>
              {categoryField}
            </>
          )}

          <label className={styles.full}>Beneficiary name
            <input name="name" defaultValue={beneficiary?.name} placeholder="e.g. House rent" maxLength={80} required />
          </label>
          <label className={styles.full}>Payment Narration / Reference Note (optional)
            <input name="narration" defaultValue={beneficiary?.narration ?? ""} maxLength={100} placeholder="e.g. Monthly rent" />
          </label>
          {error && <p className={`${styles.full} ${styles.error}`} role="alert">{error}</p>}
        </fieldset>
        <FormDialogActions>
          <button type="submit" className={beneficiary ? styles.primary : styles.secondary}
            disabled={action !== null || (replaceBank && !lookup)}>
            {action === "save" ? "Saving…" : beneficiary ? "Save changes" : "Save Beneficiary"}
          </button>
          {!beneficiary && (
            <button type="submit" value="create-rule" className={styles.primary} disabled={action !== null || !lookup}>
              Save &amp; Create Rule
            </button>
          )}
        </FormDialogActions>
      </form>
    </FormDialog>
  );
}
