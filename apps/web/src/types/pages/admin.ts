import type { AdminAccount } from "@paysplit/contracts/admin";
import type { Account } from "@paysplit/contracts/auth";

export type AdminResource<T> =
  | { status: "loading" }
  | { status: "error"; message: string; unauthorized: boolean }
  | { status: "ready"; data: T };

export type AdminContext = {
  account: AdminAccount;
  updateAccount: (account: AdminAccount) => void;
  openFunding: (recipient: Account) => void;
  fundingRevision: number;
  refreshAdminData: () => void;
};
