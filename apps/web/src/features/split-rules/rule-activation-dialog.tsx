"use client";

import { useRef } from "react";

import { FormDialog, FormDialogActions } from "@/components/forms/form-dialog";
import { formatAllocation } from "@/lib/money/split-allocation";
import type { SplitRuleReview } from "@/types/pages/split-rules";

import styles from "./split-rules.module.css";

export function RuleActivationDialog({ rule, busy, error, onConfirm, onClose }: {
  rule: SplitRuleReview;
  busy: boolean;
  error: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const resume = rule.status === "paused";

  return (
    <FormDialog dialog={dialog} title={resume ? "Resume split rule" : "Activate split rule"}
      description="Review how this rule allocates a sandbox salary." busy={busy} onClose={onClose}>
      <div className={styles.activation}>
        <dl>
          <div><dt>Rule name</dt><dd>{rule.name}</dd></div>
          <div><dt>Destination</dt><dd>{rule.destinationName}{rule.destinationCategory && ` · ${rule.destinationCategory}`}</dd></div>
          <div><dt>Method</dt><dd>{rule.allocation.method === "fixed" ? "Fixed amount" : "Percentage of salary"}</dd></div>
          <div><dt>Allocation</dt><dd>{formatAllocation(rule.allocation)}</dd></div>
          <div><dt>Priority</dt><dd>{rule.priority}</dd></div>
        </dl>
        <p>Use Run Now to review how active rules apply to a sandbox salary deposit.</p>
        {error && <p role="alert" className={styles.error}>{error}</p>}
      </div>
      <FormDialogActions>
        <button className={`${styles.primary} ${styles.previewButton}`} disabled={busy} type="button"
          onClick={() => dialog.current?.close()}>Cancel</button>
        <button className={styles.primary} disabled={busy} type="button" onClick={onConfirm}>
          {busy ? "Saving…" : resume ? "Resume rule" : "Activate rule"}
        </button>
      </FormDialogActions>
    </FormDialog>
  );
}
