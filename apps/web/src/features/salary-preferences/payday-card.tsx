"use client";

import type { ExpectedPayday } from "@paysplit/contracts/salary-preferences";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";

import { ApiRequestError } from "@/lib/api/client";
import { getSalaryPreferences } from "@/lib/api/salary-preferences";
import type { PaydayLocation, PaydayState } from "@/types/pages/salary-preferences";

import { PaydayDialog } from "./payday-dialog";
import styles from "./payday.module.css";

const dateFormatter = new Intl.DateTimeFormat("en-NG", {
  dateStyle: "long",
  timeZone: "UTC",
});
const compactDate = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeZone: "UTC",
});
const titles: Record<PaydayLocation, string> = {
  dashboard: "Expected Next Split Run",
  "split-rules": "Next expected split date",
  setup: "Expected Payday Day of Month",
  settings: "Expected Payday Day of Month",
};

export function PaydayCard({ location }: { location: PaydayLocation }) {
  const router = useRouter();
  const titleId = useId();
  const [state, setState] = useState<PaydayState>({ status: "loading" });
  const [showEditor, setShowEditor] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const request = new AbortController();
    getSalaryPreferences(request.signal).then(
      ({ expectedPayday }) => setState({ status: "ready", payday: expectedPayday }),
      (error: unknown) => {
        if (request.signal.aborted) return;
        if (error instanceof ApiRequestError && [401, 403].includes(error.status)) {
          router.replace("/sign-in");
          return;
        }
        setState({ status: "error" });
      },
    );

    return () => request.abort();
  }, [attempt, router]);

  const payday = state.status === "ready" ? state.payday : null;

  function showSavedPayday(nextPayday: ExpectedPayday) {
    setState({ status: "ready", payday: nextPayday });
    setNotice("Expected payday saved.");
  }

  return (
    <section className={styles.card} data-location={location} aria-labelledby={titleId}>
      <div className={styles.heading}>
        <h2 id={titleId}>{titles[location]}</h2>
        {state.status === "ready" && (
          <button className={styles.secondary} type="button" onClick={() => {
            setNotice("");
            setShowEditor(true);
          }}>
            {payday ? "Edit payday" : "Set payday"}
          </button>
        )}
      </div>
      {state.status === "loading" && <p role="status">Loading expected payday…</p>}
      {state.status === "error" && (
        <div className={styles.heading}>
          <p role="alert">Could not load your expected payday.</p>
          <button className={styles.secondary} type="button" onClick={() => {
            setState({ status: "loading" });
            setAttempt(attempt + 1);
          }}>Try again</button>
        </div>
      )}
      {state.status === "ready" && (payday ? (
        <>
          <time className={styles.date} dateTime={payday.nextDate}>
            {(location === "dashboard" ? compactDate : dateFormatter).format(new Date(payday.nextDate))}
          </time>
          <p>{payday.currentMonthSalaryReceived
            ? "This month’s salary was received. This is the next expected date."
            : payday.currentMonthPaydayReached
            ? "Salary still awaited. Nothing is split until the payment is confirmed."
            : location === "dashboard" ? "Estimate based on your monthly payday." : "Splits begin after salary is confirmed."}
          </p>
        </>
      ) : (
        <>
          {location === "dashboard" && <span className={styles.date} aria-hidden="true">—</span>}
          <p>Choose the day you usually get paid to see an estimate.</p>
        </>
      ))}
      <p className={styles.notice} role="status">{notice}</p>
      {showEditor && (
        <PaydayDialog dayOfMonth={payday?.dayOfMonth} onSaved={showSavedPayday}
          onClose={() => setShowEditor(false)} onSessionExpired={() => router.replace("/sign-in")} />
      )}
    </section>
  );
}
