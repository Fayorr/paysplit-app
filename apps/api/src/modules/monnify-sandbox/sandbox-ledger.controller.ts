import { sandboxAccountSchema, sandboxDepositSchema, sandboxDisbursementSchema } from "@paysplit/contracts/monnify-sandbox";

import { withBody } from "../../middleware/request-body.js";
import type { VerifiedRequestHandler, VerifiedSessionLocals } from "../../middleware/verified-session.js";
import { fundAdminSandboxAccount, setupAdminSandboxAccount } from "../admin/admin.service.js";
import { getSandboxOverview, recordSandboxDisbursement } from "./sandbox-ledger.service.js";

export const getOverview: VerifiedRequestHandler = async (_request, response) => {
  response.json(await getSandboxOverview(response.locals.session.account));
};

export const linkAccount = withBody(sandboxAccountSchema, async (input, _request, response) => {
  const { account } = response.locals.session;
  response.json(await setupAdminSandboxAccount(account, account.id, input.reference));
}) satisfies VerifiedRequestHandler;

export const recordDeposit = withBody(sandboxDepositSchema, async (input, _request, response) => {
  const { account } = response.locals.session;
  response.json(await fundAdminSandboxAccount(account, account.id, input));
}) satisfies VerifiedRequestHandler;

export const recordDisbursement = withBody(sandboxDisbursementSchema, async (input, _request, response) => {
  response.json(await recordSandboxDisbursement(response.locals.session.account, input));
}) satisfies VerifiedRequestHandler;
