"use client";

import type { AdminAccount } from "@paysplit/contracts/admin";
import { sandboxDepositSchema, type SandboxLedger } from "@paysplit/contracts/monnify-sandbox";
import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";

import { FormDialog, FormDialogActions } from "@/components/forms/form-dialog";
import { ApiRequestError } from "@/lib/api/client";
import { getSandboxOverview, linkSandboxAccount, simulateSandboxDeposit } from "@/lib/api/monnify-sandbox";
import { formatNaira, parseNairaInput } from "@/lib/money/naira";

import { useAdminResource } from "./use-admin-resource";
import styles from "./admin.module.css";

export function SandboxFundingDialog({ account, onClose, onUpdated }: {
  account: AdminAccount;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const submission = useRef(false);
  const attempt = useRef<{ id: string; amountMinor: number } | null>(null);
  const { state, setState } = useAdminResource(getSandboxOverview);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [amount, setAmount] = useState("");
  const [review, setReview] = useState<number | null>(null);

  const ledger = state.status === "ready" ? state.data.ledger : null;
  const canSubmit = state.status === "ready" && state.data.isAdmin;
  const previousMovement = ledger?.activity.find((movement) => movement.kind === "simulated_deposit");

  function update(ledger: SandboxLedger, message: string) {
    setState({ status: "ready", data: { isAdmin: true, ledger } });
    setNotice(message);
    onUpdated();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit || submission.current) return;
    setError("");

    if (ledger && review === null) {
      try {
        const minor = parseNairaInput(amount);
        if (!minor || minor > 1000000000) throw new Error("Invalid amount");
        setReview(minor);
      } catch {
        setError("Enter an amount above ₦0 and up to ₦10,000,000, with at most two decimal places.");
      }
      return;
    }

    submission.current = true;
    setBusy(true);
    setNotice("");
    try {
      if (!ledger) {
        const reference = String(new FormData(event.currentTarget).get("reference") ?? "");
        update(await linkSandboxAccount({ reference }), "Monnify sandbox account linked.");
      } else if (review !== null) {
        if (attempt.current?.amountMinor !== review) attempt.current = { id: crypto.randomUUID(), amountMinor: review };
        const input = sandboxDepositSchema.parse(attempt.current);
        const result = await simulateSandboxDeposit(input);
        attempt.current = null;
        setAmount("");
        setReview(null);
        update(result, `${formatNaira(review)} added to the sandbox balance.`);
      }
    } catch (failure) {
      setError(failure instanceof ApiRequestError ? failure.message : "Could not confirm the sandbox change. Try again.");
    } finally {
      submission.current = false;
      setBusy(false);
    }
  }

  return (
    <FormDialog dialog={dialog} title="Fund sandbox account" description="Record a simulated salary deposit in PaySplit."
      busy={busy} onClose={onClose}>
      {state.status === "loading" && <p className={styles.dialogBody} role="status">Loading sandbox account…</p>}
      {state.status === "error" && <p className={styles.dialogBody} role="alert">{state.message}</p>}
      {state.status === "ready" && !state.data.isAdmin && <p className={styles.dialogBody} role="alert">Admin access is required.</p>}
      {canSubmit && (
        <form onSubmit={submit}>
          <div className={styles.dialogBody}>
            {ledger ? <>
              <div className={styles.fundBalance}>
                <span>{ledger.account.bankName} · •••• {ledger.account.accountLastFour}</span>
                <strong>{formatNaira(ledger.balanceMinor)}</strong>
                <small>Available sandbox balance</small>
              </div>
              {review === null ? <label>Amount (₦)
                <input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal"
                  maxLength={18} placeholder="0.00" required disabled={busy} />
              </label> : <p>Simulate a deposit of <strong>{formatNaira(review)}</strong> for <strong>{account.email}</strong>.</p>}
              {previousMovement && review === null && (
                <small>Last simulated deposit {formatNaira(previousMovement.amountMinor)}</small>
              )}
            </> : <label>Monnify sandbox account reference
              <input name="reference" maxLength={128} autoComplete="off" required disabled={busy} />
            </label>}
            {error && <p className={styles.error} role="alert">{error}</p>}
            {notice && <p className={styles.success} role="status">{notice}</p>}
            {notice && previousMovement && <Link href="/dashboard/disbursements" onClick={() => dialog.current?.close()}>
              Open sandbox disbursements
            </Link>}
          </div>
          <FormDialogActions>
            {review !== null && <button className={styles.secondary} type="button" disabled={busy} onClick={() => {
              setReview(null);
              setError("");
            }}>Edit amount</button>}
            <button className={styles.primary} type="submit" disabled={busy}>
              {busy ? "Saving…" : !ledger ? "Link account" : review === null ? "Review deposit" : "Confirm simulated deposit"}
            </button>
          </FormDialogActions>
        </form>
      )}
    </FormDialog>
  );
}
