"use client";

import type { AdminPayInResult } from "@paysplit/contracts/admin";
import type { Account } from "@paysplit/contracts/auth";
import { sandboxDepositSchema, type SandboxLedger } from "@paysplit/contracts/monnify-sandbox";
import Link from "next/link";
import { useCallback, useRef, useState, type FormEvent } from "react";

import { FormDialog, FormDialogActions } from "@/components/forms/form-dialog";
import { fundAdminSandboxAccount, getAdminFundingLedger, setupAdminSandboxAccount } from "@/lib/api/admin";
import { ApiRequestError } from "@/lib/api/client";
import { formatNaira, parseNairaInput } from "@/lib/money/naira";

import { useAdminResource } from "./use-admin-resource";
import styles from "./admin.module.css";

const splitMessage: Record<AdminPayInResult["payIn"]["split"]["status"], string> = {
  split: "Active rules ran automatically.",
  no_active_rules: "No active rules, so the salary stays in the salary account.",
  no_fundable_rules: "No active rule could be funded, so the salary stays in the salary account.",
  cycle_already_split: "This month’s salary was already split, so this payment stays in the salary account. The customer can split it with Run Now.",
  failed: "The automatic split could not be confirmed.",
};

const outcomeLabel: Record<string, string> = {
  planned: "Allocated", insufficient_funds: "Skipped: insufficient funds", below_one_kobo: "Skipped: below ₦0.01",
};

const transferLabel: Record<string, string> = {
  pending: "Transfer pending", processing: "Transfer processing", retrying: "Transfer retrying",
  successful: "Paid", failed: "Transfer failed", reversed: "Returned to salary",
};

function allocationStatus(payIn: AdminPayInResult["payIn"], item: NonNullable<AdminPayInResult["payIn"]["split"]["result"]>["allocations"][number]) {
  if (item.outcome !== "planned") return outcomeLabel[item.outcome] ?? item.outcome;
  if (item.destination.kind === "wallet") return "Allocated";
  const movementId = payIn.split.result?.movementIds?.[`beneficiary:${item.destination.id}`];
  const status = movementId ? payIn.split.transferStatuses?.[movementId] : undefined;
  return status ? transferLabel[status] ?? status : "Transfer pending";
}

export function SandboxFundingDialog({ recipient, isOwnAccount, onClose, onUpdated }: {
  recipient: Account;
  isOwnAccount: boolean;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const submission = useRef(false);
  const attempt = useRef<{ id: string; amountMinor: number } | null>(null);
  const load = useCallback((signal: AbortSignal) => getAdminFundingLedger(recipient.id, signal), [recipient.id]);
  const { state, setState } = useAdminResource(load);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [amount, setAmount] = useState("");
  const [review, setReview] = useState<number | null>(null);
  const [payIn, setPayIn] = useState<AdminPayInResult["payIn"] | null>(null);

  const ledger = state.status === "ready" ? state.data : null;
  const recipientName = [recipient.firstName, recipient.lastName].filter(Boolean).join(" ") || recipient.email;
  const previousMovement = ledger?.activity.find((movement) => movement.kind === "simulated_deposit");

  function update(ledger: SandboxLedger, message: string) {
    setState({ status: "ready", data: ledger });
    setNotice(message);
    onUpdated();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state.status !== "ready" || submission.current) return;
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
        update(await setupAdminSandboxAccount(recipient.id), "Monnify sandbox account set up.");
      } else if (review !== null) {
        if (attempt.current?.amountMinor !== review) attempt.current = { id: crypto.randomUUID(), amountMinor: review };
        const input = sandboxDepositSchema.parse(attempt.current);
        const result = await fundAdminSandboxAccount(recipient.id, input);
        attempt.current = null;
        setAmount("");
        setReview(null);
        setPayIn(result.payIn);
        update(result, `${formatNaira(review)} test pay-in confirmed. ${splitMessage[result.payIn.split.status]}`);
      }
    } catch (failure) {
      setError(failure instanceof ApiRequestError ? failure.message : "Could not confirm the sandbox change. Try again.");
    } finally {
      submission.current = false;
      setBusy(false);
    }
  }

  return (
    <FormDialog dialog={dialog} title="Fund sandbox account" description={`Sandbox salary account for ${recipientName}.`}
      busy={busy} onClose={onClose}>
      {state.status === "loading" && <p className={styles.dialogBody} role="status">Loading sandbox account…</p>}
      {state.status === "error" && <p className={styles.dialogBody} role="alert">{state.message}</p>}
      {state.status === "ready" && (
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
              </label> : <p>Send a test salary pay-in of <strong>{formatNaira(review)}</strong> to <strong>{recipient.email}</strong>. It is confirmed through the same salary intake as an employer payment, then the customer’s active split rules run automatically.</p>}
              {previousMovement && review === null && (
                <small>Last simulated deposit {formatNaira(previousMovement.amountMinor)}</small>
              )}
            </> : <p>Set up a dedicated Monnify test account for <strong>{recipient.email}</strong> before adding a simulated deposit.</p>}
            {error && <p className={styles.error} role="alert">{error}</p>}
            {notice && <p className={styles.success} role="status">{notice}</p>}
            {payIn?.split.result && <table className={styles.payInResult}>
              <caption>Pay-in {payIn.providerReference}</caption>
              <thead><tr><th scope="col">Rule</th><th scope="col">Destination</th><th scope="col">Requested</th><th scope="col">Result</th></tr></thead>
              <tbody>
                {payIn.split.result.allocations.map((item) => (
                  <tr key={`${item.destination.kind}:${item.destination.id}`}>
                    <td>{item.priority}. {item.ruleName}</td><td>{item.destinationName}</td>
                    <td>{formatNaira(item.requestedMinor)}</td>
                    <td>{allocationStatus(payIn, item)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr><td colSpan={4}>Remaining in salary account: {formatNaira(payIn.split.result.remainingMinor)}</td></tr></tfoot>
            </table>}
            {notice && previousMovement && (
              <Link href={isOwnAccount ? "/dashboard/disbursements" : `/admin/users/${recipient.id}`}
                onClick={() => dialog.current?.close()}>
                {isOwnAccount ? "Open sandbox disbursements" : "View customer activity"}
              </Link>
            )}
          </div>
          <FormDialogActions>
            {review !== null && <button className={styles.secondary} type="button" disabled={busy} onClick={() => {
              setReview(null);
              setError("");
            }}>Edit amount</button>}
            <button className={styles.primary} type="submit" disabled={busy}>
              {busy ? "Saving…" : !ledger ? "Create sandbox account" : review === null ? "Review deposit" : "Confirm test pay-in"}
            </button>
          </FormDialogActions>
        </form>
      )}
    </FormDialog>
  );
}
