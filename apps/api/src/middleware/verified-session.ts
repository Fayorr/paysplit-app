import type { Account } from "@paysplit/contracts/auth";
import type { Request, RequestHandler } from "express";

import { getAccount } from "../modules/auth/auth.service.js";
import { createSessionClient } from "../modules/auth/auth.session.js";

export type VerifiedSessionLocals = {
  session: {
    account: Account;
    client: ReturnType<typeof createSessionClient>;
  };
};

export type VerifiedRequestHandler<Body = unknown> = RequestHandler<
  Record<string, string>, Body, unknown, Request["query"], VerifiedSessionLocals
>;

export const requireVerifiedSession: RequestHandler = async (request, response, next) => {
  const client = createSessionClient(request, response);
  const account = await getAccount(client);
  response.locals.session = { client, account };
  next();
};
