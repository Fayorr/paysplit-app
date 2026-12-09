"use client";

import {
  splitDestination,
  splitPriorities,
  walletSplitSettingsSchema,
  type SplitDestination,
  type SplitRule,
  type SplitRulesOverview,
} from "@paysplit/contracts/split-rules";
import Image from "next/image";
import { useRef, useState, type FormEvent } from "react";

import { ChoiceSheet } from "@/components/choice-sheet";
import { FormDialog, FormDialogActions } from "@/components/forms/form-dialog";
import { ApiRequestError } from "@/lib/api/client";
import { removeSplitRule, saveSplitRule } from "@/lib/api/split-rules";
import { formatNairaInput, parseNairaInput } from "@/lib/money/naira";
import { parseBasisPoints } from "@/lib/money/split-allocation";

import styles from "./split-rules.module.css";

const destinationKinds = [
  { kind: "wallet", label: "Move to Wallet", description: "Internal savings", icon: "/split-rules/wallet.svg" },
  { kind: "beneficiary", label: "Send to Beneficiary", description: "External bank payout", icon: "/beneficiaries/people.svg" },
] as const;

function ruleFields(rule?: SplitRule) {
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

const sheetColors = ["#16a34a", "#b91c1c", "#33a7f5", "#f97316", "#7c3aed"] as const;

export function SplitRuleDialog({ overview, initialDestination, onClose, onSaved, onRemoved, onSessionExpired }: {
  overview: SplitRulesOverview;
  initialDestination?: SplitDestination;
  onClose: () => void;
  onSaved: (rule: SplitRule) => void;
  onRemoved: (destination: SplitDestination) => void;
  onSessionExpired: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [destination, setDestination] = useState<SplitDestination>(
    initialDestination ?? { kind: overview.wallets.length ? "wallet" : "beneficiary", id: "" },
  );
  const existingRule = (selected: SplitDestination) => selected.kind === "wallet"
    ? overview.rules.find((item) => item.walletId === selected.id)
    : overview.beneficiaryRules.find((item) => item.beneficiaryId === selected.id);
  const rule = existingRule(destination);
  const [fields, setFields] = useState(() => ruleFields(rule));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [confirmRemoval, setConfirmRemoval] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const isWallet = destination.kind === "wallet";
  const destinationLabel = isWallet ? "Wallet" : "Beneficiary";
  const options = isWallet
    ? overview.wallets.map(({ id, name }) => ({ id, label: name }))
    : overview.beneficiaries.map(({ id, name, accountLastFour }) => ({ id, label: `${name} · ••••${accountLastFour}` }));
  const choices = isWallet
    ? overview.wallets.map(({ id, name, category }, index) => ({ id, label: name, detail: category, accent: sheetColors[index % sheetColors.length] }))
    : overview.beneficiaries.map(({ id, name, category, accountLastFour }) => ({ id, label: name, detail: `${category} · ••••${accountLastFour}` }));

  function selectDestination(next: SplitDestination) {
    const existing = existingRule(next);
    if (rule || existing) setFields(ruleFields(existing));
    setDestination(next);
    setError("");
    setConfirmRemoval(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || confirmRemoval) return;
    if (!destination.id) {
      setError(`Select a ${destinationLabel}.`);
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
      const saved = await saveSplitRule(destination, input.data, Boolean(rule));
      dialog.current?.close();
      onSaved(saved);
    } catch (cause) {
      if (cause instanceof ApiRequestError && cause.status === 401) {
        onSessionExpired();
        return;
      }
      setError(cause instanceof ApiRequestError ? cause.message : "Could not save your rule. Try again.");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!rule || saving) return;
    const selected = splitDestination(rule);
    setSaving(true);
    setError("");
    try {
      await removeSplitRule(selected);
      dialog.current?.close();
      onRemoved(selected);
    } catch (cause) {
      if (cause instanceof ApiRequestError && cause.status === 401) {
        onSessionExpired();
        return;
      }
      setError(cause instanceof ApiRequestError ? cause.message : "Could not remove your rule. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormDialog dialog={dialog} title={rule ? "Edit Split Rule" : "Create Split Rule"}
      description="Set how much salary to allocate to this destination."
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
          <fieldset className={styles.destinationType}>
            <legend className={styles.fieldLabel}>Destination Type</legend>
            <div className={styles.destinationChoices}>
              {destinationKinds.map(({ kind, label, description, icon }) => (
                <label className={styles.destination} key={kind}>
                  <input type="radio" name="destinationKind" value={kind} checked={destination.kind === kind} disabled={saving}
                    onChange={() => selectDestination({ kind, id: "" })} />
                  <span className={styles.destinationIcon}><Image src={icon} width={24} height={24} alt="" /></span>
                  <span><strong>{label}</strong><span>{description}</span></span>
                  <Image className={styles.selected} width={24} height={24} alt=""
                    src={destination.kind === kind ? "/split-rules/selected.svg" : "/split-rules/unselected.svg"} />
                </label>
              ))}
            </div>
          </fieldset>
          <label>
            Select {destinationLabel}
            <span className={styles.select}>
              <select name="destination" value={destination.id} required disabled={saving}
                onChange={(event) => selectDestination({ kind: destination.kind, id: event.target.value })}>
                <option value="" disabled>Select a {destinationLabel}</option>
                {options.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
              </select>
              <Image src="/onboarding/country.svg" width={24} height={24} alt="" />
              <button type="button" className={styles.chooser} disabled={saving || !options.length}
                aria-label={`Choose ${destinationLabel}`} onClick={() => setChoosing(true)}>
                {options.find(({ id }) => id === destination.id)?.label ?? "Select"}
              </button>
            </span>
          </label>
          {choosing && <ChoiceSheet title={`Choose ${destinationLabel}`}
            description={`Select the ${destinationLabel.toLowerCase()} you want to add to the split rule`}
            choices={choices} onClose={() => setChoosing(false)}
            onChoose={(id) => selectDestination({ kind: destination.kind, id })} />}
          {!options.length && <p className={styles.destinationEmpty}>Add a {destinationLabel} in Destinations first.</p>}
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
          {confirmRemoval && <p className={styles.destinationEmpty} role="status">Remove the split rule for this {destinationLabel}?</p>}
          {error && <p className={styles.error} role="alert">{error}</p>}
        </div>
        <FormDialogActions>
          {rule && (
            <button className={styles.removeDraft} type="button" disabled={saving}
              onClick={() => { if (confirmRemoval) void remove(); else setConfirmRemoval(true); }}>
              {confirmRemoval ? "Confirm removal" : "Remove Rule"}
            </button>
          )}
          {confirmRemoval
            ? <button className={styles.primary} type="button" disabled={saving} onClick={() => setConfirmRemoval(false)}>Keep rule</button>
            : <button className={styles.primary} type="submit" disabled={saving || !options.length}>
              {saving ? "Saving…" : rule && rule.status !== "draft" ? "Save Changes" : "Save Draft"}
            </button>}
        </FormDialogActions>
      </form>
    </FormDialog>
  );
}
