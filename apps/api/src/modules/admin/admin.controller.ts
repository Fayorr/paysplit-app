import {
  adminProfileSchema, type AdminAccount, type AdminOverview, type AdminProfileInput, type AdminUserDetails,
} from "@paysplit/contracts/admin";
import { z } from "zod";

import { ApiError } from "../../middleware/api-errors.js";
import { withBody } from "../../middleware/request-body.js";
import type { VerifiedRequestHandler, VerifiedSessionLocals } from "../../middleware/verified-session.js";
import { adminAccount, adminOverview, adminUserDetails, updateAdminProfile } from "./admin.service.js";

export const session: VerifiedRequestHandler<AdminAccount> = async (_request, response) => {
  response.json(await adminAccount(response.locals.session.account));
};

export const overview: VerifiedRequestHandler<AdminOverview> = async (_request, response) => {
  response.json(await adminOverview());
};

export const user: VerifiedRequestHandler<AdminUserDetails> = async (request, response) => {
  const id = z.uuid().safeParse(request.params.id);
  if (!id.success) throw new ApiError(404, "User not found.");
  response.json(await adminUserDetails(response.locals.session.account, id.data));
};

export const settings = withBody<AdminProfileInput, VerifiedSessionLocals>(adminProfileSchema, async (input, _request, response) => {
  response.json(await updateAdminProfile(response.locals.session, input));
});
