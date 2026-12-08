"use client";

import { planAllocations } from "@paysplit/contracts/split-allocations";
import {
  compareSplitRules, splitDestination, splitRuleStatusLabels,
  type SplitDestination, type SplitPreview, type SplitRule, type SplitRuleStatusInput,
} from "@paysplit/contracts/split-rules";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { CustomerHeader } from "@/components/customer-header";
import { PaydayCard } from "@/features/salary-preferences/payday-card";
import { ApiRequestError } from "@/lib/api/client";
import { getSandboxOverview } from "@/lib/api/monnify-sandbox";
import { getSalaryIncome } from "@/lib/api/salary-preferences";
import { getSplitRules, updateSplitRuleStatus } from "@/lib/api/split-rules";
import { formatNaira } from "@/lib/money/naira";
import { formatAllocation } from "@/lib/money/split-allocation";
import type { MonthlySalaryState, SplitRuleReview, SplitRulesPageState } from "@/types/pages/split-rules";

import { AllocationSummary } from "./allocation-summary";
import { RuleActivationDialog } from "./rule-activation-dialog";
import { SandboxSplitDialog } from "./sandbox-split-dialog";
import { SplitPreviewDialog } from "./split-preview-dialog";
import { SplitRuleDialog } from "./split-rule-dialog";
import styles from "./split-rules.module.css";

const dateFormatter = new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeZone: "Africa/Lagos" });
const statusFilters = ["all", "active", "paused", "draft"] as const;

export function SplitRulesWorkspace({ initialDestination }: { initialDestination?: SplitDestination }) {
  const router = useRouter();
  const [page, setPage] = useState<SplitRulesPageState>({ status: "loading" });
  const [showEditor, setShowEditor] = useState(Boolean(initialDestination));
  const [showPreview, setShowPreview] = useState(false);
  const [showSandboxSplit, setShowSandboxSplit] = useState(false);
  const [preview, setPreview] = useState<SplitPreview | null>(null);
  const [monthlySalary, setMonthlySalary] = useState<MonthlySalaryState>({ status: "loading" });
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [statusFilter, setStatusFilter] = useState<typeof statusFilters[number]>("all");
  const [activation, setActivation] = useState<SplitRuleReview | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);
  const [statusError, setStatusError] = useState("");
  const [hasSandboxAccount, setHasSandboxAccount] = useState(false);
  const goToSignIn = useCallback(() => router.replace("/sign-in"), [router]);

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
    getSandboxOverview(request.signal)
      .then(({ ledger }) => { if (!request.signal.aborted) setHasSandboxAccount(Boolean(ledger)); })
      .catch(() => {});
    getSalaryIncome(request.signal).then(
      ({ monthlySalaryMinor }) => {
        if (!request.signal.aborted) setMonthlySalary({ status: "ready", amountMinor: monthlySalaryMinor });
      },
      () => { if (!request.signal.aborted) setMonthlySalary({ status: "error" }); },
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
  const savedRules = overview ? [...overview.rules, ...overview.beneficiaryRules] : [];
  const activeRules = savedRules.filter((rule) => rule.status === "active");
  const hasActiveRules = activeRules.length > 0;
  const baseline = hasActiveRules && monthlySalary.status === "ready" && monthlySalary.amountMinor !== null
    ? planAllocations(activeRules, monthlySalary.amountMinor, ({ kind, id }) =>
      kind === "wallet" ? walletsById.get(id)?.name ?? "Wallet" : beneficiariesById.get(id)?.name ?? "Beneficiary")
    : null;
  const displayedAllocations = hasActiveRules ? baseline : preview;
  const allocationsByDestination = new Map(displayedAllocations?.allocations.map(({ destination, allocatedMinor }) =>
    [`${destination.kind}-${destination.id}`, allocatedMinor]));
  const rules = savedRules.filter((rule) => statusFilter === "all" || rule.status === statusFilter).map((rule) => {
    const destination = splitDestination(rule);
    const isWallet = destination.kind === "wallet";
    const details = (isWallet ? walletsById : beneficiariesById).get(destination.id);
    const label = isWallet ? "Wallet" : "Beneficiary";
    const collection = isWallet ? "wallets" : "beneficiaries";
    const allocatedMinor = allocationsByDestination.get(`${destination.kind}-${destination.id}`);
    return { ...rule, destination, destinationName: details?.name ?? "", destinationCategory: details?.category, label, collection, allocatedMinor };
  }).filter((rule) => `${rule.name} ${rule.label} ${rule.destinationName}`
    .toLocaleLowerCase("en-NG").includes(query))
    .sort(compareSplitRules);

  function closeEditor() {
    setShowEditor(false);
    if (initialDestination) router.replace("/split-rules");
  }

  function applyRule(destination: SplitDestination, rule?: SplitRule) {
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
    setNotice(rule ? "Split rule saved." : "Split rule removed.");
  }

  async function changeStatus(rule: SplitRule, status: SplitRuleStatusInput["status"]) {
    if (statusBusy) return;
    setStatusBusy(true);
    setStatusError("");
    setNotice("");
    try {
      const destination = splitDestination(rule);
      const updated = await updateSplitRuleStatus(destination, status);
      applyRule(destination, updated);
      setNotice(status === "paused" ? "Split rule paused." : "Split rule active in the sandbox.");
      setActivation(null);
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) router.replace("/sign-in");
      else setStatusError(error instanceof ApiRequestError ? error.message : "Could not update the rule status.");
    } finally {
      setStatusBusy(false);
    }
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
                ? <><Link href="/split-rules">Split Rules</Link><span aria-hidden="true">/</span><span aria-current="page">Manage Rule</span></>
                : <span aria-current="page">Split Rules</span>}
            </nav>
          </div>
          <div className={styles.titleActions}>
            {hasSandboxAccount && (
              <Link href="/dashboard/disbursements" className={`${styles.primary} ${styles.previewButton}`}>Sandbox disbursements</Link>
            )}
            {hasSandboxAccount && hasActiveRules && (
              <button className={styles.primary} type="button" onClick={() => setShowSandboxSplit(true)}>Run Now</button>
            )}
            {validDestination && hasDestinations && <>
              {savedRules.some((rule) => rule.status !== "paused") && (
                <button className={`${styles.primary} ${styles.previewButton}`} type="button"
                  onClick={() => setShowPreview(true)}>Preview split</button>
              )}
              <button className={styles.primary} type="button" onClick={() => { setNotice(""); setShowEditor(true); }}>
                <Image src="/wallets/plus.svg" width={16} height={16} alt="" /> Add New Rule
              </button>
            </>}
          </div>
        </div>
        <p className={styles.notice} role="status">{notice}</p>
        {statusError && !activation && <p className={styles.error} role="alert">{statusError}</p>}
        {page.status === "loading" && <p className={styles.feedback} role="status">Loading split rules…</p>}
        {page.status === "error" && <p className={styles.feedback} role="alert">{page.message}</p>}
        {overview && !validDestination && <p className={styles.feedback} role="alert">Destination not found.</p>}
        {overview && (
          <div className={styles.panel}>
            <AllocationSummary result={displayedAllocations} ruleCount={savedRules.length}
              monthlySalary={hasActiveRules ? monthlySalary : undefined} />
            <section className={styles.rules} aria-labelledby="rules-title">
              <header className={styles.rulesHeader}>
                <h2 id="rules-title">All Salary Rules</h2>
                {savedRules.length > 0 && <div className={styles.titleActions}>
                  <input aria-label="Search split rules" type="search" placeholder="Search"
                    value={search} onChange={(event) => setSearch(event.target.value)} />
                  <div className={styles.statusFilters} role="group" aria-label="Filter rule status">
                    {statusFilters.map((filter) => (
                      <button key={filter} type="button" aria-pressed={statusFilter === filter}
                        onClick={() => setStatusFilter(filter)}>{filter === "all" ? "All" : splitRuleStatusLabels[filter]}</button>
                    ))}
                  </div>
                </div>}
              </header>
              {rules.length > 0 && (
                <div className={styles.tableScroll} role="region" aria-label="Split rules table" tabIndex={0}>
                  <table>
                    <thead>
                      <tr><th scope="col">Rule Name</th><th scope="col">Destination</th><th scope="col">Method</th>
                        <th scope="col">Date Created</th><th scope="col">{hasActiveRules ? "Monthly Allocation" : "Preview Allocation"}</th>
                        <th scope="col">Priority</th><th scope="col">Status</th><th scope="col">Action</th></tr>
                    </thead>
                    <tbody>
                      {rules.map((rule) => (
                        <tr key={`${rule.destination.kind}-${rule.destination.id}`}>
                          <th scope="row">{rule.name}</th>
                          <td>{rule.destinationName} <span className={styles.destinationKind}>{rule.label}</span></td>
                          <td>{formatAllocation(rule.allocation)}</td>
                          <td><time dateTime={rule.createdAt}>{dateFormatter.format(new Date(rule.createdAt))}</time></td>
                          <td>{rule.allocatedMinor === undefined ? "—" : formatNaira(rule.allocatedMinor)}</td>
                          <td>{rule.priority}</td>
                          <td><span className={styles.ruleStatus} data-status={rule.status}>{splitRuleStatusLabels[rule.status]}</span></td>
                          <td><div className={styles.ruleActions}>
                            {rule.status === "active"
                              ? <button className={styles.edit} type="button" title="Pause rule" disabled={statusBusy}
                                aria-label={`Pause ${rule.name}`} onClick={() => void changeStatus(rule, "paused")}>
                                <span className={styles.pauseIcon} aria-hidden="true" />
                              </button>
                              : <button className={styles.statusAction} type="button" disabled={statusBusy} onClick={() => {
                                setStatusError("");
                                setActivation(rule);
                              }}>{rule.status === "paused" ? "Resume" : "Activate"}</button>}
                            <Link className={styles.edit} href={`/split-rules/${rule.collection}/${rule.destination.id}`}
                              aria-label={`Edit ${rule.name}`}>
                              <Image src="/split-rules/edit.svg" width={24} height={24} alt="" />
                            </Link>
                          </div></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {!rules.length && (
                <div className={styles.empty}>
                  {savedRules.length ? "No rules match your filters." : "No split rules yet."}
                  {!hasDestinations && <> Add a <Link href="/destinations">Wallet</Link> or a{" "}
                    <Link href="/destinations/beneficiaries">Beneficiary</Link> to set up a rule.</>}
                </div>
              )}
              <p className={styles.rulesFoot}>Showing {rules.length} of {savedRules.length} saved rules</p>
            </section>
            <PaydayCard location="split-rules" />
          </div>
        )}
        {activation && <RuleActivationDialog rule={activation} busy={statusBusy} error={statusError}
          onConfirm={() => void changeStatus(activation, "active")} onClose={() => {
            setActivation(null);
            setStatusError("");
          }} />}
        {showPreview &&
          <SplitPreviewDialog onClose={() => setShowPreview(false)} onCalculated={setPreview}
            onSessionExpired={() => router.replace("/sign-in")} />}
        {showSandboxSplit && <SandboxSplitDialog onClose={() => setShowSandboxSplit(false)} onSessionExpired={goToSignIn} />}
        {overview && hasDestinations && showEditor && validDestination && (
          <SplitRuleDialog overview={overview} initialDestination={initialDestination} onClose={closeEditor}
            onSaved={(rule) => applyRule(splitDestination(rule), rule)} onRemoved={applyRule}
            onSessionExpired={() => router.replace("/sign-in")} />
        )}
      </main>
    </div>
  );
}
