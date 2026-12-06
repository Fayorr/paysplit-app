"use client";

import type { Wallet } from "@paysplit/contracts/wallets";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { ApiRequestError } from "@/lib/api/client";
import { getWallet, getWallets } from "@/lib/api/wallets";
import type { WalletPageState } from "@/types/pages/wallets";

import { WalletDialog } from "./wallet-dialog";
import { WalletCollection, WalletDetails } from "./wallet-views";
import styles from "./wallets.module.css";

export function WalletWorkspace({ walletId }: { walletId?: string }) {
  const router = useRouter();
  const [page, setPage] = useState<WalletPageState>({ status: "loading" });
  const [dialogOpen, setDialogOpen] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const request = new AbortController();
    const load = walletId
      ? getWallet(walletId, request.signal).then((wallet) => [wallet])
      : getWallets(request.signal);

    load.then(
      (wallets) => setPage({ status: "ready", wallets }),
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

  function onSaved(wallet: Wallet) {
    setPage((previous) => {
      if (previous.status !== "ready") return previous;
      const wallets = walletId
        ? [wallet]
        : [wallet, ...previous.wallets.filter((item) => item.id !== wallet.id)];
      return { status: "ready", wallets };
    });
    setNotice(walletId ? "Wallet updated." : "Wallet created.");
    setDialogOpen(false);
  }

  return (
    <div className={styles.screen}>
      <header className={styles.header}>
        <Link href="/dashboard" className={styles.brand}>
          <Image src="/wallets/brand.svg" width={30} height={30} alt="" /> PaySplit
        </Link>
        <nav aria-label="Main">
          <Link href="/dashboard">Dashboard</Link>
          <Link href="/destinations" className={styles.activeNav} aria-current={walletId ? undefined : "page"}>
            Destinations
          </Link>
        </nav>
      </header>
      <main className={styles.main}>
        <div className={styles.titleBar}>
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
        {page.status === "loading" && <p role="status" className={styles.feedback}>Loading Wallets…</p>}
        {page.status === "error" && <p role="alert" className={styles.feedback}>{page.message}</p>}
        {currentWallet && <WalletDetails wallet={currentWallet} edit={showDialog} />}
        {!walletId && page.status === "ready" && <WalletCollection wallets={page.wallets} create={showDialog} />}

        {dialogOpen && (
          <WalletDialog wallet={currentWallet} onClose={() => setDialogOpen(false)} onSaved={onSaved}
            onSessionExpired={() => router.replace("/sign-in")} />
        )}
      </main>
    </div>
  );
}
