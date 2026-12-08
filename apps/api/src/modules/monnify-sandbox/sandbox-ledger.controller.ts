import { sandboxDisbursementSchema, sandboxSplitConfirmationSchema } from "@paysplit/contracts/monnify-sandbox";

import { ApiError } from "../../middleware/api-errors.js";
import { withBody } from "../../middleware/request-body.js";
import type { VerifiedRequestHandler, VerifiedSessionLocals } from "../../middleware/verified-session.js";
import { getSandboxOverview, recordSandboxDisbursement } from "./sandbox-ledger.service.js";
import { confirmSandboxSplit, reviewSandboxSplit } from "./sandbox-split.service.js";

export const getOverview: VerifiedRequestHandler = async (_request, response) => {
  response.json(await getSandboxOverview(response.locals.session.account));
};

export const rejectUnscopedFunding: VerifiedRequestHandler = () => {
  throw new ApiError(409, "Refresh Manage Users and select the customer to fund.", "FUNDING_RECIPIENT_REQUIRED");
};

export const recordDisbursement = withBody(sandboxDisbursementSchema, async (input, _request, response) => {
  response.json(await recordSandboxDisbursement(response.locals.session.account, input));
}) satisfies VerifiedRequestHandler;

export const reviewSplit: VerifiedRequestHandler = async (_request, response) => {
  response.json(await reviewSandboxSplit(response.locals.session));
};

export const confirmSplit = withBody(sandboxSplitConfirmationSchema, async (input, _request, response) => {
  response.json(await confirmSandboxSplit(response.locals.session, input));
}) satisfies VerifiedRequestHandler;
