"use client";

import {
  splitPriorities,
  walletSplitSettingsSchema,
  type SplitRulesOverview,
  type WalletSplitRule,
} from "@paysplit/contracts/split-rules";
import Image from "next/image";
import { useRef, useState, type FormEvent } from "react";

import { FormDialog, FormDialogActions } from "@/components/forms/form-dialog";
import { ApiRequestError } from "@/lib/api/client";
import { saveWalletRule } from "@/lib/api/split-rules";
import { formatNairaInput, parseNairaInput } from "@/lib/money/naira";
import { parseBasisPoints } from "@/lib/money/split-allocation";

import styles from "./split-rules.module.css";

function ruleFields(rule?: WalletSplitRule) {
  const allocation = rule?.allocation;
  return {
    name: rule?.name ?? "",
    priority: rule?.priority ?? 10,
    method: allocation?.method ?? "fixed",
    value: !allocation ? "" : allocation.method === "fixed"
      ? formatNairaInput(allocation.amountMinor)
      : String(allocation.basisPoints / 100),
  };
}

export function SplitRuleDialog({ overview, initialWalletId, onClose, onSaved, onSessionExpired }: {
  overview: SplitRulesOverview;
  initialWalletId?: string;
  onClose: () => void;
  onSaved: (rule: WalletSplitRule) => void;
  onSessionExpired: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [walletId, setWalletId] = useState(initialWalletId ?? "");
  const rule = overview.rules.find((item) => item.walletId === walletId);
  const [fields, setFields] = useState(() => ruleFields(rule));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function selectWallet(id: string) {
    const existing = overview.rules.find((item) => item.walletId === id);
    if (rule || existing) setFields(ruleFields(existing));
    setWalletId(id);
    setError("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    if (!walletId) {
      setError("Select a Wallet.");
      return;
    }

    let allocation;
    try {
      allocation = fields.method === "fixed"
        ? { method: "fixed", amountMinor: parseNairaInput(fields.value) }
        : { method: "percentage", basisPoints: parseBasisPoints(fields.value) };
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Check the allocation value.");
      return;
    }

    const input = walletSplitSettingsSchema.safeParse({ name: fields.name, priority: fields.priority, allocation });
    if (!input.success) {
      setError(input.error.issues[0]?.message ?? "Check the rule details.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const saved = await saveWalletRule(walletId, input.data, Boolean(rule));
      dialog.current?.close();
      onSaved(saved);
    } catch (cause) {
      if (cause instanceof ApiRequestError && cause.status === 401) {
        onSessionExpired();
        return;
      }
      setError(cause instanceof ApiRequestError ? cause.message : "Could not save your draft. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormDialog dialog={dialog} title={rule ? "Edit Split Rule" : "Create Split Rule"}
      description="Set how much salary to allocate to this Wallet."
      busy={saving} onClose={onClose}>
      <form method="post" onSubmit={submit}>
        <div className={styles.fields}>
          <div className={styles.twoFields}>
            <label>
              Rule Name
              <input name="name" value={fields.name} autoFocus required maxLength={100} placeholder="e.g. Monthly rent"
                onChange={(event) => setFields({ ...fields, name: event.target.value })} />
            </label>
            <label>
              Priority
              <span className={styles.select}>
                <select name="priority" value={fields.priority}
                  onChange={(event) => setFields({ ...fields, priority: Number(event.target.value) as typeof fields.priority })}>
                  {splitPriorities.map((priority) => <option key={priority} value={priority}>{priority}</option>)}
                </select>
                <Image src="/onboarding/country.svg" width={24} height={24} alt="" />
              </span>
            </label>
          </div>
          <div>
            <p className={styles.fieldLabel}>Destination Type</p>
            <div className={styles.destination}>
              <span className={styles.destinationIcon}>
                <Image src="/split-rules/wallet.svg" width={24} height={24} alt="" />
              </span>
              <span><strong>Move to Wallet</strong><span>Internal savings</span></span>
              <Image className={styles.selected} src="/split-rules/selected.svg" width={24} height={24} alt="" />
            </div>
          </div>
          <label>
            Select Wallet
            <span className={styles.select}>
              <select name="wallet" value={walletId} onChange={(event) => selectWallet(event.target.value)} required>
                <option value="" disabled>Select a Wallet</option>
                {overview.wallets.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
              <Image src="/onboarding/country.svg" width={24} height={24} alt="" />
            </span>
          </label>
          <fieldset className={styles.allocation}>
            <legend>Allocation Method &amp; Value</legend>
            <div className={styles.methods}>
              <label><input type="radio" name="method" checked={fields.method === "fixed"}
                onChange={() => setFields({ ...fields, method: "fixed", value: "" })} /> <span>Fixed Amount (₦)</span></label>
              <label><input type="radio" name="method" checked={fields.method === "percentage"}
                onChange={() => setFields({ ...fields, method: "percentage", value: "" })} /> <span>Percentage (%)</span></label>
            </div>
            <input name="allocationValue" inputMode="decimal" required maxLength={24}
              aria-label={fields.method === "fixed" ? "Fixed amount in naira" : "Percentage of salary"}
              aria-describedby="allocation-hint" value={fields.value}
              placeholder={fields.method === "fixed" ? "e.g. ₦30,000" : "e.g. 10"}
              onChange={(event) => setFields({ ...fields, value: event.target.value })} />
            <p id="allocation-hint">
              {fields.method === "percentage" ? "Based on the original confirmed salary. " : ""}
              Priority 1 runs first.
            </p>
          </fieldset>
          {error && <p className={styles.error} role="alert">{error}</p>}
        </div>
        <FormDialogActions>
          <button className={styles.primary} type="submit" disabled={saving}>{saving ? "Saving…" : "Save Draft"}</button>
        </FormDialogActions>
      </form>
    </FormDialog>
  );
}
