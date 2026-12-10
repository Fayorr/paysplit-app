"use client";

import type { Beneficiary } from "@paysplit/contracts/beneficiaries";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { CustomerHeader } from "@/components/customer-header";
import { listBeneficiaries } from "@/lib/api/beneficiaries";
import { ApiRequestError } from "@/lib/api/client";
import { getBeneficiaryRule } from "@/lib/api/split-rules";
import type { BeneficiariesPageState, BeneficiaryDialogState } from "@/types/pages/beneficiaries";

import { BeneficiaryDialog } from "./beneficiary-dialog";
import { BeneficiaryCollection, BeneficiaryDetails, BeneficiaryDetailsSkeleton } from "./beneficiary-views";
import { RemoveBeneficiaryDialog } from "./remove-beneficiary-dialog";
import styles from "./beneficiaries.module.css";

export function BeneficiariesWorkspace({ id }: { id?: string }) {
  const router = useRouter();
  const [page, setPage] = useState<BeneficiariesPageState>({ status: "loading" });
  const [dialog, setDialog] = useState<BeneficiaryDialogState | null>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const request = id
      ? getBeneficiaryRule(id, controller.signal).then(({ beneficiary, rule }) => ({ beneficiaries: [beneficiary], rule }))
      : listBeneficiaries(controller.signal).then((beneficiaries) => ({ beneficiaries, rule: null }));
    request.then(
      (overview) => setPage({ status: "ready", ...overview }),
      (reason: unknown) => {
        if (controller.signal.aborted) return;
        if (reason instanceof ApiRequestError && [401, 403].includes(reason.status)) {
          router.replace("/sign-in");
          return;
        }
        setPage({ status: "error", message: reason instanceof ApiRequestError
          ? reason.message : "Could not load your Beneficiaries." });
      },
    );
    return () => controller.abort();
  }, [id, router]);

  const current = id && page.status === "ready" ? page.beneficiaries[0] : undefined;
  function openDialog(mode: "edit" | "remove", beneficiary: Beneficiary) {
    setNotice("");
    setDialog({ mode, beneficiary });
  }

  function applySaved(beneficiary: Beneficiary, startRule: boolean) {
    if (startRule) {
      router.push(`/split-rules/beneficiaries/${beneficiary.id}`);
    } else if (dialog?.mode === "edit") {
      setPage((previous) => previous.status === "ready" ? {
        ...previous,
        beneficiaries: previous.beneficiaries.map((item) => item.id === beneficiary.id ? beneficiary : item),
      } : previous);
      setNotice("Beneficiary updated.");
    } else {
      router.push(`/destinations/beneficiaries/${beneficiary.id}`);
    }
  }

  return (
    <div className={styles.screen}>
      <CustomerHeader current="/destinations" />
      <main className={styles.main}>
        <header className={styles.heading} data-detail={id ? "" : undefined}>
          <h1>Destinations</h1>
          <nav aria-label="Breadcrumb">
            <Link href="/dashboard">Dashboard</Link><span aria-hidden="true">/</span>
            <Link href="/destinations">Destinations</Link><span aria-hidden="true">/</span>
            {id ? <Link href="/destinations/beneficiaries">Beneficiaries</Link> : <span aria-current="page">Beneficiaries</span>}
            {current && <><span aria-hidden="true">/</span><span aria-current="page">{current.name}</span></>}
          </nav>
        </header>
        {id && page.status === "loading" && <BeneficiaryDetailsSkeleton />}
        {page.status === "error" && <p className={styles.feedback} role="alert">{page.message}</p>}
        <p className={styles.notice} role="status">{notice}</p>
        {current && page.status === "ready" && <BeneficiaryDetails beneficiary={current} rule={page.rule}
          onEdit={() => openDialog("edit", current)} onRemove={() => openDialog("remove", current)} />}
        {!id && page.status !== "error" &&
          <BeneficiaryCollection beneficiaries={page.status === "ready" ? page.beneficiaries : null} onAdd={() => setDialog({ mode: "new" })}
            onEdit={(beneficiary) => openDialog("edit", beneficiary)} onRemove={(beneficiary) => openDialog("remove", beneficiary)} />}
        {(dialog?.mode === "new" || dialog?.mode === "edit") &&
          <BeneficiaryDialog beneficiary={dialog.mode === "edit" ? dialog.beneficiary : undefined}
            onClose={() => setDialog(null)} onSaved={applySaved} />}
        {dialog?.mode === "remove" && <RemoveBeneficiaryDialog id={dialog.beneficiary.id} name={dialog.beneficiary.name}
          onClose={() => setDialog(null)} onRemoved={() => {
            if (id) router.replace("/destinations/beneficiaries");
            else {
              setPage((previous) => previous.status === "ready" ? {
                ...previous,
                beneficiaries: previous.beneficiaries.filter((item) => item.id !== dialog.beneficiary.id),
              } : previous);
              setNotice("Beneficiary removed.");
            }
          }} />}
      </main>
    </div>
  );
}
