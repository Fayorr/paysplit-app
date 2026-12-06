"use client";

import { compareSplitRules, splitDestination, type SplitDestination, type SplitPreview, type SplitRule } from "@paysplit/contracts/split-rules";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { CustomerHeader } from "@/components/customer-header";
import { PaydayCard } from "@/features/salary-preferences/payday-card";
import { ApiRequestError } from "@/lib/api/client";
import { getSplitRules } from "@/lib/api/split-rules";
import { formatNaira } from "@/lib/money/naira";
import { formatAllocation } from "@/lib/money/split-allocation";
import type { SplitRulesPageState } from "@/types/pages/split-rules";

import { AllocationSummary } from "./allocation-summary";
import { SplitPreviewDialog } from "./split-preview-dialog";
import { SplitRuleDialog } from "./split-rule-dialog";
import styles from "./split-rules.module.css";

const dateFormatter = new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeZone: "Africa/Lagos" });

export function SplitRulesWorkspace({ initialDestination }: { initialDestination?: SplitDestination }) {
  const router = useRouter();
  const [page, setPage] = useState<SplitRulesPageState>({ status: "loading" });
  const [showEditor, setShowEditor] = useState(Boolean(initialDestination));
  const [showPreview, setShowPreview] = useState(false);
  const [preview, setPreview] = useState<SplitPreview | null>(null);
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const request = new AbortController();
    getSplitRules(request.signal).then(
      (overview) => setPage({ status: "ready", overview }),
      (error: unknown) => {
        if (request.signal.aborted) return;
        if (error instanceof ApiRequestError && (error.status === 401 || error.status === 403)) {
          router.replace("/sign-in");
          return;
        }
        setPage({ status: "error", message: error instanceof ApiRequestError ? error.message : "Could not load your split rules." });
      },
    );
    return () => request.abort();
  }, [router]);

  const overview = page.status === "ready" ? page.overview : undefined;
  const walletsById = new Map(overview?.wallets.map((wallet) => [wallet.id, wallet]));
  const beneficiariesById = new Map(overview?.beneficiaries.map((beneficiary) => [beneficiary.id, beneficiary]));
  const hasDestinations = walletsById.size > 0 || beneficiariesById.size > 0;
  const validDestination = !initialDestination || (initialDestination.kind === "wallet"
    ? walletsById.has(initialDestination.id) : beneficiariesById.has(initialDestination.id));
  const query = search.trim().toLocaleLowerCase("en-NG");
  const drafts = overview ? [...overview.rules, ...overview.beneficiaryRules] : [];
  const previewAllocations = new Map(preview?.allocations.map(({ destination, allocatedMinor }) =>
    [`${destination.kind}-${destination.id}`, allocatedMinor]));
  const rules = drafts.map((rule) => {
    const destination = splitDestination(rule);
    const isWallet = destination.kind === "wallet";
    const destinationName = (isWallet ? walletsById : beneficiariesById).get(destination.id)?.name ?? "";
    const label = isWallet ? "Wallet" : "Beneficiary";
    const collection = isWallet ? "wallets" : "beneficiaries";
    return { ...rule, destination, destinationName, label, collection };
  }).filter((rule) => `${rule.name} ${rule.label} ${rule.destinationName}`
    .toLocaleLowerCase("en-NG").includes(query))
    .sort(compareSplitRules);

  function closeEditor() {
    setShowEditor(false);
    if (initialDestination) router.replace("/split-rules");
  }

  function applyDraft(destination: SplitDestination, rule?: SplitRule) {
    setPreview(null);
    setPage((previous) => {
      if (previous.status !== "ready") return previous;
      const next = { ...previous.overview };
      if (destination.kind === "wallet") {
        next.rules = next.rules.filter((item) => item.walletId !== destination.id);
        if (rule && "walletId" in rule) next.rules.push(rule);
      } else {
        next.beneficiaryRules = next.beneficiaryRules.filter((item) => item.beneficiaryId !== destination.id);
        if (rule && "beneficiaryId" in rule) next.beneficiaryRules.push(rule);
      }
      return { status: "ready", overview: next };
    });
    setNotice(rule ? "Split rule draft saved." : "Split rule draft removed.");
  }

  return (
    <div className={styles.screen}>
      <CustomerHeader current="/split-rules" />
      <main className={styles.main}>
        <div className={styles.titleBar}>
          <div>
            <h1>Split Rules</h1>
            <nav aria-label="Breadcrumb">
              <Link href="/dashboard">Dashboard</Link><span aria-hidden="true">/</span>
              {initialDestination
                ? <><Link href="/split-rules">Split Rules</Link><span aria-hidden="true">/</span><span aria-current="page">Draft Rule</span></>
                : <span aria-current="page">Split Rules</span>}
            </nav>
          </div>
          {validDestination && hasDestinations && (
            <div className={styles.titleActions}>
              {drafts.length > 0 && (
                <button className={`${styles.primary} ${styles.previewButton}`} type="button"
                  onClick={() => setShowPreview(true)}>Preview split</button>
              )}
              <button className={styles.primary} type="button" onClick={() => { setNotice(""); setShowEditor(true); }}>
                <Image src="/wallets/plus.svg" width={16} height={16} alt="" /> Add New Rule
              </button>
            </div>
          )}
        </div>
        <p className={styles.notice} role="status">{notice}</p>
        {page.status === "loading" && <p className={styles.feedback} role="status">Loading split rules…</p>}
        {page.status === "error" && <p className={styles.feedback} role="alert">{page.message}</p>}
        {overview && !validDestination && <p className={styles.feedback} role="alert">Destination not found.</p>}
        {overview && (
          <div className={styles.panel}>
            <AllocationSummary result={preview} drafts={drafts.length} />
            <section className={styles.rules} aria-labelledby="drafts-title">
              <header className={styles.rulesHeader}>
                <h2 id="drafts-title">All Salary Rules</h2>
                {Boolean(drafts.length) && (
                  <input aria-label="Search split rules" type="search" placeholder="Search"
                    value={search} onChange={(event) => setSearch(event.target.value)} />
                )}
              </header>
              {rules.length > 0 && (
                <div className={styles.tableScroll} role="region" aria-label="Split rules table" tabIndex={0}>
                  <table>
                    <thead>
                      <tr><th scope="col">Rule Name</th><th scope="col">Destination</th><th scope="col">Method</th>
                        <th scope="col">Date Created</th><th scope="col">Preview Allocation</th>
                        <th scope="col">Priority</th><th scope="col">Status</th><th scope="col">Action</th></tr>
                    </thead>
                    <tbody>
                      {rules.map((rule) => (
                        <tr key={`${rule.destination.kind}-${rule.destination.id}`}>
                          <th scope="row">{rule.name}</th>
                          <td>{rule.destinationName} <span className={styles.destinationKind}>{rule.label}</span></td>
                          <td>{formatAllocation(rule.allocation)}</td>
                          <td><time dateTime={rule.createdAt}>{dateFormatter.format(new Date(rule.createdAt))}</time></td>
                          <td>{preview ? formatNaira(previewAllocations.get(`${rule.destination.kind}-${rule.destination.id}`) ?? 0) : "—"}</td>
                          <td>{rule.priority}</td>
                          <td><span className={styles.draft}>Draft</span></td>
                          <td>
                            <Link className={styles.edit} href={`/split-rules/${rule.collection}/${rule.destination.id}`}
                              aria-label={`Edit ${rule.name}`}>
                              <Image src="/split-rules/edit.svg" width={24} height={24} alt="" />
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {!rules.length && (
                <div className={styles.empty}>
                  {drafts.length ? "No drafts match your search." : "No split rules yet."}
                  {!hasDestinations && <> Add a <Link href="/destinations">Wallet</Link> or a{" "}
                    <Link href="/destinations/beneficiaries">Beneficiary</Link> to set up a rule.</>}
                </div>
              )}
              <p className={styles.rulesFoot}>Showing {rules.length} of {drafts.length} saved drafts</p>
            </section>
            <PaydayCard location="split-rules" />
          </div>
        )}
        {showPreview &&
          <SplitPreviewDialog onClose={() => setShowPreview(false)} onCalculated={setPreview}
            onSessionExpired={() => router.replace("/sign-in")} />}
        {overview && hasDestinations && showEditor && validDestination && (
          <SplitRuleDialog overview={overview} initialDestination={initialDestination} onClose={closeEditor}
            onSaved={(rule) => applyDraft(splitDestination(rule), rule)} onRemoved={applyDraft}
            onSessionExpired={() => router.replace("/sign-in")} />
        )}
      </main>
    </div>
  );
}
