"use client";

import type { WalletSplitRule } from "@paysplit/contracts/split-rules";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { CustomerHeader } from "@/components/customer-header";
import { PaydayCard } from "@/features/salary-preferences/payday-card";
import { ApiRequestError } from "@/lib/api/client";
import { getSplitRules } from "@/lib/api/split-rules";
import { formatAllocation } from "@/lib/money/split-allocation";
import type { SplitRulesPageState } from "@/types/pages/split-rules";

import { SplitRuleDialog } from "./split-rule-dialog";
import styles from "./split-rules.module.css";

export function SplitRulesWorkspace({ walletId }: { walletId?: string }) {
  const router = useRouter();
  const [page, setPage] = useState<SplitRulesPageState>({ status: "loading" });
  const [showEditor, setShowEditor] = useState(Boolean(walletId));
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
  const validWallet = !walletId || walletsById.has(walletId);
  const query = search.trim().toLocaleLowerCase("en-NG");
  const rules = overview?.rules.filter((rule) =>
    `${rule.name} ${walletsById.get(rule.walletId)?.name ?? ""}`.toLocaleLowerCase("en-NG").includes(query),
  ) ?? [];

  function closeEditor() {
    setShowEditor(false);
    if (walletId) router.replace("/split-rules");
  }

  function saveDraft(rule: WalletSplitRule) {
    setPage((previous) => {
      if (previous.status !== "ready") return previous;
      const rules = [...previous.overview.rules.filter((item) => item.walletId !== rule.walletId), rule];
      rules.sort((first, second) => first.priority - second.priority ||
        first.createdAt.localeCompare(second.createdAt) || first.walletId.localeCompare(second.walletId));
      return { status: "ready", overview: { ...previous.overview, rules } };
    });
    setNotice("Split rule draft saved.");
    closeEditor();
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
              {walletId
                ? <><Link href="/split-rules">Split Rules</Link><span aria-hidden="true">/</span><span aria-current="page">Draft Rule</span></>
                : <span aria-current="page">Split Rules</span>}
            </nav>
          </div>
          {validWallet && Boolean(overview?.wallets.length) && (
            <button className={styles.primary} type="button" onClick={() => { setNotice(""); setShowEditor(true); }}>
              <Image src="/wallets/plus.svg" width={16} height={16} alt="" /> Add New Rule
            </button>
          )}
        </div>
        <p className={styles.notice} role="status">{notice}</p>
        {page.status === "loading" && <p className={styles.feedback} role="status">Loading split rules…</p>}
        {page.status === "error" && <p className={styles.feedback} role="alert">{page.message}</p>}
        {overview && walletId && !validWallet && <p className={styles.feedback} role="alert">Wallet not found.</p>}
        {overview && (
          <div className={styles.panel}>
            <div className={styles.overview}>
              <div className={styles.summary}>
                <div><span>Saved drafts</span><strong>{overview.rules.length}</strong></div>
                <p>Identity verification and salary account setup are required to activate a rule.</p>
              </div>
              <PaydayCard location="split-rules" />
            </div>
            <section className={styles.rules} aria-labelledby="drafts-title">
              <header className={styles.rulesHeader}>
                <h2 id="drafts-title">Split Rule Drafts</h2>
                {Boolean(overview.rules.length) && (
                  <input aria-label="Search split rules" type="search" placeholder="Search"
                    value={search} onChange={(event) => setSearch(event.target.value)} />
                )}
              </header>
              {rules.length > 0 && (
                <div className={styles.tableScroll} role="region" aria-label="Split rules table" tabIndex={0}>
                  <table>
                    <thead>
                      <tr><th scope="col">Rule Name</th><th scope="col">Wallet</th><th scope="col">Allocation</th>
                        <th scope="col">Priority</th><th scope="col">Status</th><th scope="col">Action</th></tr>
                    </thead>
                    <tbody>
                      {rules.map((rule) => (
                        <tr key={rule.walletId}>
                          <th scope="row">{rule.name}</th>
                          <td>{walletsById.get(rule.walletId)?.name ?? "Wallet"}</td>
                          <td>{formatAllocation(rule.allocation)}</td>
                          <td>{rule.priority}</td>
                          <td><span className={styles.draft}>Draft</span></td>
                          <td>
                            <Link className={styles.edit} href={`/split-rules/wallets/${rule.walletId}`} aria-label={`Edit ${rule.name}`}>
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
                  {overview.rules.length ? "No drafts match your search." : "No split rules yet."}
                  {!overview.wallets.length && <> <Link href="/destinations">Create a Wallet</Link> to set up a rule.</>}
                </div>
              )}
            </section>
          </div>
        )}
        {overview && overview.wallets.length > 0 && showEditor && validWallet && (
          <SplitRuleDialog overview={overview} initialWalletId={walletId} onClose={closeEditor}
            onSaved={saveDraft} onSessionExpired={() => router.replace("/sign-in")} />
        )}
      </main>
    </div>
  );
}
