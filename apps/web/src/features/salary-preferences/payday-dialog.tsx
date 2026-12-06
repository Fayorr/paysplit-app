"use client";

import type { ExpectedPayday } from "@paysplit/contracts/salary-preferences";
import Image from "next/image";
import { useId, useRef, useState, type FormEvent } from "react";

import { FormDialog, FormDialogActions } from "@/components/forms/form-dialog";
import { ApiRequestError } from "@/lib/api/client";
import { saveSalaryPreferences } from "@/lib/api/salary-preferences";

import styles from "./payday.module.css";

const calendarDays = Array.from({ length: 31 }, (_, index) => index + 1);

export function PaydayDialog({ dayOfMonth, onSaved, onClose, onSessionExpired }: {
  dayOfMonth?: number;
  onSaved: (payday: ExpectedPayday) => void;
  onClose: () => void;
  onSessionExpired: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const descriptionId = useId();
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const selectedDay = Number(new FormData(event.currentTarget).get("dayOfMonth"));
    setSaving(true);
    setError("");

    try {
      const { expectedPayday } = await saveSalaryPreferences({ dayOfMonth: selectedDay });
      onSaved(expectedPayday);
      dialog.current?.close();
    } catch (error) {
      if (error instanceof ApiRequestError && [401, 403].includes(error.status)) {
        onSessionExpired();
        return;
      }
      setError("Could not save your expected payday. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormDialog dialog={dialog} title={dayOfMonth ? "Edit expected payday" : "Set expected payday"}
      description="Choose the day you usually get paid." busy={saving} onClose={onClose}>
      <form method="post" onSubmit={(event) => void save(event)}>
        <div className={styles.fields}>
          <label>
            Day of the month
            <span className={styles.select}>
              <select name="dayOfMonth" defaultValue={dayOfMonth ?? ""} required aria-describedby={descriptionId}>
                <option value="" disabled>Select a day</option>
                {calendarDays.map((day) => <option key={day} value={day}>{day}</option>)}
              </select>
              <Image src="/onboarding/country.svg" width={24} height={24} alt="" />
            </span>
          </label>
          <p id={descriptionId}>Shorter months use the last calendar day.</p>
          {error && <p className={styles.error} role="alert">{error}</p>}
        </div>
        <FormDialogActions>
          <button className={styles.save} type="submit" disabled={saving}>
            {saving ? "Saving…" : "Save payday"}
          </button>
        </FormDialogActions>
      </form>
    </FormDialog>
  );
}
