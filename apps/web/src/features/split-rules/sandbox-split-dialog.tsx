"use client";

import type { SandboxSplitResult, SandboxSplitReview } from "@paysplit/contracts/monnify-sandbox";
import { useEffect, useRef, useState } from "react";

import { FormDialog, FormDialogActions } from "@/components/forms/form-dialog";
import { ApiRequestError } from "@/lib/api/client";
import { confirmSandboxSplit, reviewSandboxSplit } from "@/lib/api/monnify-sandbox";
import { formatNaira } from "@/lib/money/naira";

import { SplitAllocationBreakdown } from "./split-preview-dialog";
import styles from "./split-preview.module.css";

const depositDate = new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" });

export function SandboxSplitDialog({ onClose, onSessionExpired }: { onClose: () => void; onSessionExpired: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const confirmationPending = useRef(false);
  const [review, setReview] = useState<SandboxSplitReview | null>(null);
  const [result, setResult] = useState<SandboxSplitResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const request = new AbortController();
    reviewSandboxSplit(request.signal).then(setReview, (failure: unknown) => {
      if (request.signal.aborted) return;
      if (failure instanceof ApiRequestError && failure.status === 401) onSessionExpired();
      // An empty salary balance is an ordinary state, not a failure.
      else if (failure instanceof ApiRequestError && (failure.code === "PS007" || failure.code === "PS013")) setNotice(failure.message);
      else setError(failure instanceof ApiRequestError ? failure.message : "Could not load a sandbox split review.");
    });
    return () => request.abort();
  }, [onSessionExpired]);

  async function confirm() {
    if (!review || confirmationPending.current) return;
    confirmationPending.current = true;
    setBusy(true);
    setError("");
    try {
      setResult(await confirmSandboxSplit({ depositId: review.depositId, reviewToken: review.reviewToken }));
    } catch (failure) {
      if (failure instanceof ApiRequestError && failure.status === 401) onSessionExpired();
      else {
        if (failure instanceof ApiRequestError && failure.status === 409) setReview(null);
        setError(failure instanceof ApiRequestError ? failure.message : "Could not confirm the split. Try again.");
      }
    } finally {
      confirmationPending.current = false;
      setBusy(false);
    }
  }

  const breakdown = result ?? review;
  const partial = result?.allocations.some((allocation) => allocation.outcome !== "planned");
  const title = !result ? "Run sandbox split" : partial ? "Sandbox split partially completed" : "Sandbox split complete";

  return (
    <FormDialog dialog={dialog} title={title}
      description={result ? undefined : "Apply your active rules in priority order to the money in your salary account."}
      busy={busy} onClose={onClose}>
      <div className={styles.fields}>
        {!breakdown && !error && !notice && <p role="status">Loading allocations…</p>}
        {notice && <p role="status">{notice}</p>}
        {breakdown && <>
          <p className={styles.depositDate}>{breakdown.basis === "balance"
            ? `Salary account balance as of ${depositDate.format(new Date(breakdown.depositAt))}`
            : `Deposit received ${depositDate.format(new Date(breakdown.depositAt))}`}</p>
          <SplitAllocationBreakdown result={breakdown} availableMinor={breakdown.availableMinor} completed={Boolean(result)} />
        </>}
        {review?.allocatedMinor === 0 && <p className={styles.error}>Your salary balance is too low to fund any of your active rules.</p>}
        {result && <p role="status">{formatNaira(result.allocatedMinor)} debited from your sandbox salary balance.</p>}
        {error && <p className={styles.error} role="alert">{error}</p>}
      </div>
      {(breakdown || error || notice) && <FormDialogActions>
        {review && !result && review.allocatedMinor > 0
          ? <button className={styles.primary} type="button" disabled={busy} onClick={() => void confirm()}>
            {busy ? "Running split…" : "Confirm sandbox split"}
          </button>
          : <button className={styles.primary} type="button" onClick={() => dialog.current?.close()}>
            {result ? "Done" : notice ? "Close" : "Close review"}
          </button>}
      </FormDialogActions>}
    </FormDialog>
  );
}
