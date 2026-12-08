"use client";

import type { SplitPreview, SplitPreviewAllocation } from "@paysplit/contracts/split-rules";
import { useId, useRef, useState, type FormEvent } from "react";

import { FormDialog, FormDialogActions } from "@/components/forms/form-dialog";
import { ApiRequestError } from "@/lib/api/client";
import { previewSplit } from "@/lib/api/split-rules";
import { formatNaira, parseNairaInput } from "@/lib/money/naira";

import styles from "./split-preview.module.css";

function outcomeText(allocation: SplitPreviewAllocation, completed: boolean) {
  if (allocation.outcome === "planned") return completed ? "Allocated" : "Would allocate";
  if (allocation.outcome === "below_one_kobo") return "Skipped · Below one kobo";
  return `Skipped · Only ${formatNaira(allocation.availableBeforeMinor)} left`;
}

export function SplitAllocationBreakdown({ result, availableMinor, completed = false }: {
  result: SplitPreview; availableMinor?: number; completed?: boolean;
}) {
  const label = useId();

  return (
    <section className={styles.result} aria-labelledby={label}>
      <h3 id={label}>{completed ? "Split result" : "Estimated split"}</h3>
      <dl className={styles.totals}>
        <div><dt>{availableMinor === undefined ? "Sample salary" : "Original deposit"}</dt><dd>{formatNaira(result.amountMinor)}</dd></div>
        {availableMinor !== undefined && availableMinor !== result.amountMinor &&
          <div><dt>Available from deposit</dt><dd>{formatNaira(availableMinor)}</dd></div>}
        <div><dt>Total allocation</dt><dd>{formatNaira(result.allocatedMinor)}</dd></div>
        <div><dt>{availableMinor === undefined ? "Remaining salary" : "Remaining from deposit"}</dt><dd>{formatNaira(result.remainingMinor)}</dd></div>
      </dl>
      {result.allocations.length ? (
        <ol className={styles.allocations}>
          {result.allocations.map((allocation) => {
            const { destination } = allocation;
            return (
              <li key={`${destination.kind}-${destination.id}`}>
                <div>
                  <strong>{allocation.ruleName}</strong>
                  <p>{allocation.destinationName} · Priority {allocation.priority}</p>
                  <p>{outcomeText(allocation, completed)}</p>
                </div>
                <p className={styles.requested}>
                  {allocation.outcome !== "planned" && "Requested "}{formatNaira(allocation.requestedMinor)}
                </p>
              </li>
            );
          })}
        </ol>
      ) : <p>There are no active or draft rules to preview.</p>}
    </section>
  );
}

export function SplitPreviewDialog({ onClose, onSessionExpired, onCalculated }: {
  onClose: () => void;
  onSessionExpired: () => void;
  onCalculated: (preview: SplitPreview) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<SplitPreview | null>(null);

  async function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    let amountMinor;
    try {
      amountMinor = parseNairaInput(value);
    } catch {
      setError("Enter a positive sample salary in naira with up to two decimal places.");
      return;
    }
    if (amountMinor === null) {
      setError("Enter a sample salary.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const preview = await previewSplit(amountMinor);
      setResult(preview);
      onCalculated(preview);
    } catch (reason) {
      if (reason instanceof ApiRequestError && reason.status === 401) {
        onSessionExpired();
        return;
      }
      setError(reason instanceof ApiRequestError ? reason.message : "Could not preview the split. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormDialog dialog={dialog} title="Preview split"
      description="See how active and draft rules would allocate a sample salary." busy={busy} onClose={onClose}>
      <form method="post" onSubmit={(event) => void calculate(event)}>
        <div className={styles.fields}>
          <label>Sample salary amount (₦)
            <input name="sampleSalary" inputMode="decimal" placeholder="e.g. 250,000" value={value}
              maxLength={24} autoFocus required disabled={busy} onChange={(event) => {
                setValue(event.target.value);
                setResult(null);
                setError("");
              }} />
          </label>
          {error && <p className={styles.error} role="alert">{error}</p>}
          {result && <SplitAllocationBreakdown result={result} />}
          <p className={styles.status} role="status">
            {result ? "Preview calculated." : ""}
          </p>
        </div>
        <FormDialogActions>
          <button className={styles.primary} type="submit" disabled={busy}>{busy ? "Calculating…" : "Calculate preview"}</button>
        </FormDialogActions>
      </form>
    </FormDialog>
  );
}
