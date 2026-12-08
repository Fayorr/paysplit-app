import type { AdminAccount } from "@paysplit/contracts/admin";

export type AdminResource<T> =
  | { status: "loading" }
  | { status: "error"; message: string; unauthorized: boolean }
  | { status: "ready"; data: T };

export type AdminContext = {
  account: AdminAccount;
  updateAccount: (account: AdminAccount) => void;
  openFunding: () => void;
  fundingRevision: number;
};
