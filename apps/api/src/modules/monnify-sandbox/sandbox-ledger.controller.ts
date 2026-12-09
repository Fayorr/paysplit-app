import {
  notificationPreferencesSchema, sandboxDisbursementSchema, sandboxHistoryQuerySchema, sandboxSplitConfirmationSchema,
  statementQuerySchema,
} from "@paysplit/contracts/monnify-sandbox";
import { z } from "zod";

import { ApiError } from "../../middleware/api-errors.js";
import { withBody } from "../../middleware/request-body.js";
import type { VerifiedRequestHandler } from "../../middleware/verified-session.js";
import { recordAudit } from "../audit/audit.service.js";
import { readNotificationPreferences, saveNotificationPreferences } from "../notifications/notification.service.js";
import { getTransfer, listTransfers, processTransfer, retryTransfer, returnTransferToSalary } from "../payouts/payout.service.js";
import { buildStatement, receiptPdf, statementCsv, statementPdf } from "../statements/statement.service.js";
import { getSandboxActivity, getSandboxInsights } from "./sandbox-activity.service.js";
import { getSandboxOverview, recordSandboxDisbursement } from "./sandbox-ledger.service.js";
import { confirmSandboxSplit, reviewSandboxSplit } from "./sandbox-split.service.js";

export const getOverview: VerifiedRequestHandler = async (_request, response) => {
  response.json(await getSandboxOverview(response.locals.session.account));
};

export const getActivity: VerifiedRequestHandler = async (request, response) => {
  const query = sandboxHistoryQuerySchema.safeParse(request.query);
  if (!query.success) throw new ApiError(400, "Check the activity search or cursor.");
  response.json(await getSandboxActivity(response.locals.session.account, query.data));
};

export const getInsights: VerifiedRequestHandler = async (_request, response) => {
  response.json(await getSandboxInsights(response.locals.session.account));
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

const transferId = (value: unknown) => {
  const id = z.uuid().safeParse(value);
  if (!id.success) throw new ApiError(404, "That transfer was not found.");
  return id.data;
};

export const listBeneficiaryTransfers: VerifiedRequestHandler = async (_request, response) => {
  response.json(await listTransfers(response.locals.session.account.id));
};

export const getBeneficiaryTransfer: VerifiedRequestHandler = async (request, response) => {
  const userId = response.locals.session.account.id;
  const id = transferId(request.params.id);
  await processTransfer(id).catch(() => undefined);
  response.json(await getTransfer(userId, id));
};

export const retryBeneficiaryTransfer: VerifiedRequestHandler = async (request, response) => {
  const { id: userId } = response.locals.session.account;
  response.json(await retryTransfer(userId, transferId(request.params.id), userId));
};

export const returnBeneficiaryTransfer: VerifiedRequestHandler = async (request, response) => {
  const { id: userId } = response.locals.session.account;
  response.json(await returnTransferToSalary(userId, transferId(request.params.id), userId));
};

export const downloadStatement: VerifiedRequestHandler = async (request, response) => {
  const { format, ...range } = request.query as Record<string, string>;
  const query = statementQuerySchema.safeParse(range);
  if (!query.success) throw new ApiError(400, "Choose a valid statement period.");
  const { account } = response.locals.session;
  const statement = await buildStatement(account, query.data);
  const name = `paysplit-statement-${query.data.from}-to-${query.data.to}`;
  response.setHeader("Cache-Control", "no-store");
  if (format === "pdf") {
    response.type("application/pdf").attachment(`${name}.pdf`).send(statementPdf(statement, account));
  } else {
    response.type("text/csv; charset=utf-8").attachment(`${name}.csv`).send(statementCsv(statement));
  }
};

export const downloadReceipt: VerifiedRequestHandler = async (request, response) => {
  const id = z.uuid().safeParse(request.params.id);
  if (!id.success) throw new ApiError(404, "That transaction was not found.");
  response.setHeader("Cache-Control", "no-store");
  response.type("application/pdf").attachment(`paysplit-receipt-${id.data}.pdf`)
    .send(await receiptPdf(response.locals.session.account, id.data));
};

export const getNotificationPreferences: VerifiedRequestHandler = async (_request, response) => {
  response.json(await readNotificationPreferences(response.locals.session.account.id));
};

export const putNotificationPreferences = withBody(notificationPreferencesSchema, async (input, _request, response) => {
  const userId = response.locals.session.account.id;
  await saveNotificationPreferences(userId, input);
  await recordAudit({ actorId: userId, userId, action: "settings.notifications_updated", detail: input });
  response.json(input);
}) satisfies VerifiedRequestHandler;
