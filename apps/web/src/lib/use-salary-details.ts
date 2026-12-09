"use client";

import type { SandboxAccount } from "@paysplit/contracts/monnify-sandbox";
import type { SalaryIncome } from "@paysplit/contracts/salary-preferences";
import { useEffect, useState } from "react";

import { getSandboxOverview } from "@/lib/api/monnify-sandbox";
import { getSalaryIncome } from "@/lib/api/salary-preferences";
import { formatNaira } from "@/lib/money/naira";

export type SalaryDetails = {
  loading: boolean;
  income: SalaryIncome | null;
  account: SandboxAccount | null;
};

/** Saved salary income and the linked salary collection account, for profile and account menus. */
export function useSalaryDetails(): SalaryDetails {
  const [details, setDetails] = useState<SalaryDetails>({ loading: true, income: null, account: null });
  useEffect(() => {
    const request = new AbortController();
    Promise.all([
      getSalaryIncome(request.signal).catch(() => null),
      getSandboxOverview(request.signal).then((overview) => overview.ledger?.account ?? null).catch(() => null),
    ]).then(([income, account]) => {
      if (!request.signal.aborted) setDetails({ loading: false, income, account });
    });
    return () => request.abort();
  }, []);
  return details;
}

export function salaryAmountText(details: SalaryDetails) {
  return details.income?.monthlySalaryMinor ? formatNaira(details.income.monthlySalaryMinor) : "";
}

export function accountNumberText(details: SalaryDetails) {
  return details.account ? `•••• ${details.account.accountLastFour}` : details.loading ? "…" : "—";
}

export function bankNameText(details: SalaryDetails) {
  return details.account?.bankName ?? (details.loading ? "Checking…" : "Salary account pending");
}
