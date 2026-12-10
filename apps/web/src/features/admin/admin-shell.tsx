"use client";

import type { AdminAccount } from "@paysplit/contracts/admin";
import type { Account } from "@paysplit/contracts/auth";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

import { getAdminSession } from "@/lib/api/admin";
import { authRequest } from "@/lib/api/auth";
import type { AdminContext } from "@/types/pages/admin";

import { Skeleton } from "@/components/skeleton";

import { AdminPageSkeleton } from "./admin-skeletons";
import { SandboxFundingDialog } from "./sandbox-funding-dialog";
import { useAdminResource } from "./use-admin-resource";
import styles from "./admin.module.css";

const actions = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/users", label: "Manage Users" },
  { href: "/admin/settings", label: "Settings" },
] as const;

const Context = createContext<AdminContext | null>(null);

export function useAdmin() {
  const value = useContext(Context);
  if (!value) throw new Error("The admin workspace requires a verified admin session.");
  return value;
}

export function AdminBrand({ href = "/admin" }: { href?: string }) {
  return <Link className={styles.brand} href={href}>
    <Image src="/wallets/brand.svg" alt="" width={30} height={30} />Paysplit
  </Link>;
}

export function adminName(account: Pick<AdminAccount, "firstName" | "lastName" | "email">) {
  return [account.firstName, account.lastName].filter(Boolean).join(" ") || account.email || "Unknown user";
}

export function AdminAvatar({ name }: { name: string }) {
  return <span className={styles.avatar} aria-hidden="true">
    {name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}
  </span>;
}

/** The admin top bar. Navigation renders at once; the account chip waits for the admin session. */
function AdminBar({ pathname, account }: { pathname: string; account?: ReactNode }) {
  return (
    <header className={styles.bar}>
      <AdminBrand />
      <nav className={styles.nav} aria-label="Admin navigation">
        {actions.map(({ href, label }) => {
          const current = href === "/admin" ? pathname === href : pathname.startsWith(href);
          return <Link key={href} href={href} aria-current={current ? "page" : undefined}>{label}</Link>;
        })}
      </nav>
      <div className={styles.utilities}>
        <Link className={styles.iconControl} href="/admin/users" aria-label="Search users">
          <Image src="/dashboard/search.svg" width={20} height={20} alt="" />
        </Link>
        <Link className={styles.iconControl} href="/admin#salary-activity" aria-label="Recent salary activity">
          <Image src="/dashboard/bell.svg" width={20} height={20} alt="" />
        </Link>
        {account ?? <Skeleton width={92} height={40} radius={12} />}
      </div>
    </header>
  );
}

function ProtectedAdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { state, setState } = useAdminResource(getAdminSession);
  const [fundingRecipient, setFundingRecipient] = useState<Account | null>(null);
  const [fundingRevision, setFundingRevision] = useState(0);

  useEffect(() => {
    if (state.status !== "error") return;
    const query = new URLSearchParams({ next: pathname });
    if (!state.unauthorized) query.set("session", "unavailable");
    router.replace(`/admin/login?${query}`);
  }, [pathname, router, state]);

  if (state.status !== "ready") {
    return <div className={styles.screen}>
      <AdminBar pathname={pathname} />
      {state.status === "error"
        ? <main className={styles.main}><p role="status">Opening admin sign-in…</p></main>
        : <AdminPageSkeleton pathname={pathname} />}
    </div>;
  }

  const { data: account } = state;
  const name = adminName(account);
  return (
    <Context.Provider value={{
      account, updateAccount: (data) => setState({ status: "ready", data }),
      openFunding: setFundingRecipient, fundingRevision,
      refreshAdminData: () => setFundingRevision((value) => value + 1),
    }}>
      <div className={styles.screen}>
        <AdminBar pathname={pathname} account={<Link className={styles.account} href="/admin/settings" aria-label="Admin account settings">
          <AdminAvatar name={name} /><span>{account.firstName || "Admin"}</span>
        </Link>} />
        {children}
        {fundingRecipient && <SandboxFundingDialog key={fundingRecipient.id} recipient={fundingRecipient}
          isOwnAccount={fundingRecipient.id === account.id}
          onClose={() => setFundingRecipient(null)} onUpdated={() => setFundingRevision((value) => value + 1)} />}
      </div>
    </Context.Provider>
  );
}

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return pathname === "/admin/login" ? children : <ProtectedAdminShell>{children}</ProtectedAdminShell>;
}

export async function signOutAdmin() {
  await authRequest("sign-out", { method: "POST" });
}
