import { profileInputSchema, type ProfileBasics, type ProfileOverview } from "@paysplit/contracts/profile";
import type { Request, RequestHandler } from "express";

import { withBody } from "../../middleware/request-body.js";
import type { VerifiedSessionLocals } from "../../middleware/verified-session.js";
import * as profiles from "./profile.service.js";

export const getProfile: RequestHandler<
  Record<string, string>, ProfileOverview, unknown, Request["query"], VerifiedSessionLocals
> = async (_request, response) => {
  const { account, client } = response.locals.session;
  const profile = await profiles.getProfile(client, account.id);

  response.json({ account, profile });
};

export const saveProfile = withBody<ProfileBasics, VerifiedSessionLocals>(
  profileInputSchema,
  async (input, _request, response) => {
    const { account, client } = response.locals.session;
    const profile = await profiles.saveProfile(client, account.id, input);

    response.json(profile);
  },
);
