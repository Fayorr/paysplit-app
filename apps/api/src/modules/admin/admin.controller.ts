import {
  adminProfileSchema, type AdminAccount, type AdminOverview, type PaydayRunSummary, type AdminProfileInput, type AdminUserDetails,
} from "@paysplit/contracts/admin";
import { sandboxDepositSchema, type SandboxDepositInput, type SandboxLedger } from "@paysplit/contracts/monnify-sandbox";
import { z } from "zod";

import { ApiError } from "../../middleware/api-errors.js";
import { withBody } from "../../middleware/request-body.js";
import type { VerifiedRequestHandler, VerifiedSessionLocals } from "../../middleware/verified-session.js";
import { runPaydayAutomation } from "../payday-runs/payday-run.service.js";
import {
  adminAccount, adminOverview, adminUserDetails, fundAdminSandboxAccount, getAdminFundingLedger, setupAdminSandboxAccount, updateAdminProfile,
} from "./admin.service.js";

function userIdParam(value: unknown) {
  const id = z.uuid().safeParse(value);
  if (!id.success) throw new ApiError(404, "User not found.");
  return id.data;
}

export const session: VerifiedRequestHandler<AdminAccount> = async (_request, response) => {
  response.json(await adminAccount(response.locals.session.account));
};

export const overview: VerifiedRequestHandler<AdminOverview> = async (_request, response) => {
  response.json(await adminOverview());
};

export const user: VerifiedRequestHandler<AdminUserDetails> = async (request, response) => {
  response.json(await adminUserDetails(response.locals.session.account, userIdParam(request.params.id)));
};

export const sandbox: VerifiedRequestHandler<SandboxLedger | null> = async (request, response) => {
  response.json(await getAdminFundingLedger(response.locals.session.account, userIdParam(request.params.id)));
};

export const setupSandbox: VerifiedRequestHandler<SandboxLedger> = async (request, response) => {
  response.json(await setupAdminSandboxAccount(response.locals.session.account, userIdParam(request.params.id)));
};

export const fundSandbox = withBody<SandboxDepositInput, VerifiedSessionLocals>(
  sandboxDepositSchema,
  async (input, request, response) => {
    response.json(await fundAdminSandboxAccount(response.locals.session.account, userIdParam(request.params.id), input));
  },
);

export const settings = withBody<AdminProfileInput, VerifiedSessionLocals>(adminProfileSchema, async (input, _request, response) => {
  response.json(await updateAdminProfile(response.locals.session, input));
});

export const paydayRun: VerifiedRequestHandler<PaydayRunSummary> = async (_request, response) => {
  const summary = await runPaydayAutomation();
  console.info("Admin ran payday automation", { adminId: response.locals.session.account.id });
  response.json(summary);
};
