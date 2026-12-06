"use client";

import { useRef, useState } from "react";

import { FormDialog, FormDialogActions } from "@/components/forms/form-dialog";
import { removeBeneficiary } from "@/lib/api/beneficiaries";
import { ApiRequestError } from "@/lib/api/client";

import styles from "./beneficiaries.module.css";

export function RemoveBeneficiaryDialog({ id, name, onClose, onRemoved }: {
  id: string;
  name: string;
  onClose: () => void;
  onRemoved: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function confirmRemoval() {
    setBusy(true);
    setError("");
    try {
      await removeBeneficiary(id);
      onRemoved();
      dialog.current?.close();
    } catch (reason) {
      setError(reason instanceof ApiRequestError ? reason.message : "Could not remove this Beneficiary. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormDialog dialog={dialog} title="Remove Beneficiary" description={`Remove ${name} from your saved recipients?`}
      busy={busy} onClose={onClose}>
      {error && <p className={`${styles.feedback} ${styles.error}`} role="alert">{error}</p>}
      <FormDialogActions>
        <button className={styles.secondary} type="button" disabled={busy} onClick={() => dialog.current?.close()}>Cancel</button>
        <button className={`${styles.secondary} ${styles.remove}`} type="button" disabled={busy} onClick={() => void confirmRemoval()}>
          {busy ? "Removing…" : "Remove Beneficiary"}
        </button>
      </FormDialogActions>
    </FormDialog>
  );
}
