"use client";

import {
  walletAccents,
  walletCategories,
  walletSettingsSchema,
  type Wallet,
} from "@paysplit/contracts/wallets";
import Image from "next/image";
import { useRef, useState, type FormEvent } from "react";

import { FormDialog, FormDialogActions } from "@/components/forms/form-dialog";
import { ApiRequestError } from "@/lib/api/client";
import { createWallet, updateWallet } from "@/lib/api/wallets";
import { formatNairaInput, parseNairaInput } from "@/lib/money/naira";

import styles from "./wallets.module.css";

export function WalletDialog({
  wallet,
  onClose,
  onSaved,
  onSessionExpired,
}: {
  wallet?: Wallet;
  onClose: () => void;
  onSaved: (wallet: Wallet, startRule: boolean) => void;
  onSessionExpired: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const walletId = useRef(wallet?.id);
  const [accent, setAccent] = useState<Wallet["accent"]>(wallet?.accent ?? "Green");
  const [withoutTarget, setWithoutTarget] = useState(wallet?.targetAmountMinor === null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    const data = new FormData(event.currentTarget);
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const startRule = !wallet && submitter instanceof HTMLButtonElement && submitter.value === "create-rule";
    let targetAmountMinor: number | null;
    try {
      targetAmountMinor = parseNairaInput(String(data.get("targetAmount") ?? ""));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Enter a valid target amount.");
      return;
    }

    const settings = walletSettingsSchema.safeParse({
      name: data.get("name"),
      category: data.get("category"),
      description: data.get("description"),
      accent,
      targetAmountMinor,
    });

    if (!settings.success) {
      setError(settings.error.issues[0]?.message ?? "Check your Wallet details and try again.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      walletId.current ??= crypto.randomUUID();
      const saved = wallet
        ? await updateWallet(wallet.id, settings.data)
        : await createWallet({ id: walletId.current, ...settings.data });

      dialog.current?.close();
      onSaved(saved, startRule);
    } catch (cause) {
      if (cause instanceof ApiRequestError && cause.status === 401) {
        onSessionExpired();
        return;
      }
      setError(cause instanceof ApiRequestError ? cause.message : "Could not save your Wallet. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormDialog dialog={dialog} title={wallet ? "Edit Wallet" : "Create New Wallet"} busy={saving} onClose={onClose}>
      <form method="post" onSubmit={submit}>
        <div className={styles.formFields}>
          <label>
            Wallet Name
            <input name="name" placeholder="e.g. Children’s school fees" required maxLength={100}
              defaultValue={wallet?.name} autoFocus />
          </label>
          <label>
            Select Category
            <span className={styles.selectWrap}>
              <select name="category" defaultValue={wallet?.category ?? ""} required>
                <option value="" disabled>Select</option>
                {walletCategories.map((category) => <option key={category}>{category}</option>)}
              </select>
              <Image src="/onboarding/country.svg" width={24} height={24} alt="" />
            </span>
          </label>
          <div className={styles.targetField}>
            <label>
              Budget Target Amount (₦)
              <input name="targetAmount" inputMode="decimal" placeholder="e.g. ₦1,500,000" maxLength={24}
                disabled={withoutTarget}
                defaultValue={wallet?.targetAmountMinor ? formatNairaInput(wallet.targetAmountMinor) : ""} />
            </label>
            <label className={styles.noTarget}>
              <input type="checkbox" checked={withoutTarget} onChange={(event) => setWithoutTarget(event.target.checked)} />
              No Targeted Amount
            </label>
          </div>
          <label>
            Accent Color
            <span className={`${styles.selectWrap} ${styles.accentSelect}`} data-accent={accent}>
              <span className={styles.formSwatch} aria-hidden="true">
                {accent === "Green" && <Image src="/wallets/green.svg" width={31} height={31} alt="" />}
              </span>
              <select name="accent" value={accent} onChange={(event) => setAccent(event.target.value as Wallet["accent"])}>
                {walletAccents.map((colour) => <option key={colour}>{colour}</option>)}
              </select>
              <Image className={styles.selectArrow} src="/onboarding/country.svg" width={24} height={24} alt="" />
            </span>
          </label>
          <label className={styles.description}>
            Description (optional)
            <textarea name="description" placeholder="What are you saving for?" maxLength={500}
              defaultValue={wallet?.description ?? ""} rows={2} />
          </label>
          {error && <p className={styles.formError} role="alert">{error}</p>}
        </div>
        <FormDialogActions>
          {wallet ? (
            <>
              <button className={styles.secondary} type="button" disabled={saving} onClick={() => dialog.current?.close()}>Cancel</button>
              <button className={styles.primary} type="submit" disabled={saving}>{saving ? "Saving…" : "Save Wallet"}</button>
            </>
          ) : (
            <>
              <button className={styles.secondary} type="submit" disabled={saving}>Save Wallet</button>
              <button className={styles.primary} type="submit" value="create-rule" disabled={saving}>
                {saving ? "Saving…" : "Save & Create Rule"}
              </button>
            </>
          )}
        </FormDialogActions>
      </form>
    </FormDialog>
  );
}
