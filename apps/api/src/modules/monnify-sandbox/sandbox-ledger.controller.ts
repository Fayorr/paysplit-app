import { sandboxAccountSchema, sandboxDepositSchema, sandboxDisbursementSchema } from "@paysplit/contracts/monnify-sandbox";

import { withBody } from "../../middleware/request-body.js";
import type { VerifiedRequestHandler, VerifiedSessionLocals } from "../../middleware/verified-session.js";
import { getSandboxOverview, linkSandboxAccount, postSandboxMovement } from "./sandbox-ledger.service.js";

export const getOverview: VerifiedRequestHandler = async (_request, response) => {
  response.json(await getSandboxOverview(response.locals.session.account));
};

export const linkAccount = withBody(sandboxAccountSchema, async (input, _request, response) => {
  response.json(await linkSandboxAccount(response.locals.session.account, input.reference));
}) satisfies VerifiedRequestHandler;

export const recordDeposit = withBody(sandboxDepositSchema, async (input, _request, response) => {
  const { account } = response.locals.session;
  const ledger = await postSandboxMovement(account, input, null);
  console.info("Admin sandbox deposit confirmed", { adminId: account.id, reference: input.id, amountMinor: input.amountMinor });
  response.json(ledger);
}) satisfies VerifiedRequestHandler;

export const recordDisbursement = withBody(sandboxDisbursementSchema, async (input, _request, response) => {
  response.json(await postSandboxMovement(response.locals.session.account, input, input.beneficiaryId));
}) satisfies VerifiedRequestHandler;
