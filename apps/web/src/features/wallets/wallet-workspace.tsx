"use client";

import type { Wallet } from "@paysplit/contracts/wallets";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { CustomerHeader } from "@/components/customer-header";
import { SuccessDialog } from "@/components/success-dialog";
import { ApiRequestError } from "@/lib/api/client";
import { getWalletRule } from "@/lib/api/split-rules";
import { getWallets } from "@/lib/api/wallets";
import type { WalletPageState } from "@/types/pages/wallets";

import { WalletDialog } from "./wallet-dialog";
import { WalletCollection, WalletDetails, WalletDetailsSkeleton } from "./wallet-views";
import styles from "./wallets.module.css";

export function WalletWorkspace({ walletId }: { walletId?: string }) {
  const router = useRouter();
  const [page, setPage] = useState<WalletPageState>({ status: "loading" });
  const [dialogOpen, setDialogOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [created, setCreated] = useState(false);

  useEffect(() => {
    const request = new AbortController();
    const load = walletId
      ? getWalletRule(walletId, request.signal).then(({ wallet, rule }) => ({ wallets: [wallet], rule }))
      : getWallets(request.signal).then((wallets) => ({ wallets, rule: null }));

    load.then(
      (data) => setPage({ status: "ready", ...data }),
      (error: unknown) => {
        if (request.signal.aborted) return;

        if (error instanceof ApiRequestError && (error.status === 401 || error.status === 403)) {
          router.replace("/sign-in");
          return;
        }

        setPage({
          status: "error",
          message: error instanceof ApiRequestError ? error.message : "Could not load your Wallets. Try again.",
        });
      },
    );

    return () => request.abort();
  }, [router, walletId]);

  const currentWallet = walletId && page.status === "ready" ? page.wallets[0] : undefined;

  function showDialog() {
    setNotice("");
    setDialogOpen(true);
  }

  function onSaved(wallet: Wallet, startRule: boolean) {
    setPage((previous) => {
      if (previous.status !== "ready") return previous;
      const wallets = walletId
        ? [{ ...wallet, sandboxBalanceMinor: wallet.sandboxBalanceMinor ?? previous.wallets[0]?.sandboxBalanceMinor }]
        : [wallet, ...previous.wallets.filter((item) => item.id !== wallet.id)];
      return { ...previous, wallets };
    });
    setNotice(walletId ? "Wallet updated." : "Wallet created.");
    setDialogOpen(false);
    if (startRule) router.push(`/split-rules/wallets/${wallet.id}`);
    else if (!walletId) setCreated(true);
  }

  return (
    <div className={styles.screen}>
      <CustomerHeader current="/destinations" />
      <main className={styles.main}>
        <div className={styles.titleBar} data-detail={walletId ? "" : undefined}>
          <h1>Destinations</h1>
          <nav aria-label="Breadcrumb">
            <Link href="/dashboard">Dashboard</Link><span aria-hidden="true">/</span>
            {walletId
              ? <Link href="/destinations">Destinations</Link>
              : <span aria-current="page">Destinations</span>}
            {currentWallet && <><span aria-hidden="true">/</span><span aria-current="page">{currentWallet.name}</span></>}
          </nav>
        </div>
        <div className={styles.notice} role="status">{notice}</div>
        {page.status === "error" && <p role="alert" className={styles.feedback}>{page.message}</p>}
        {walletId && page.status === "loading" && <WalletDetailsSkeleton walletId={walletId} />}
        {currentWallet && page.status === "ready" && <WalletDetails wallet={currentWallet} rule={page.rule} edit={showDialog} />}
        {!walletId && page.status !== "error" && (
          <WalletCollection wallets={page.status === "ready" ? page.wallets : null} create={showDialog} />
        )}

        {created && <SuccessDialog title="Wallet Created Successfully" message="Your wallet has been created successfully!"
          onClose={() => setCreated(false)} />}
        {dialogOpen && (
          <WalletDialog wallet={currentWallet} onClose={() => setDialogOpen(false)} onSaved={onSaved}
            onSessionExpired={() => router.replace("/sign-in")} />
        )}
      </main>
    </div>
  );
}
