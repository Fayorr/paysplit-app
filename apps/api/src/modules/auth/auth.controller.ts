import {
  emailSchema,
  loginSchema,
  passwordResetSchema,
  registrationSchema,
  verificationSchema,
} from "@paysplit/contracts/auth";
import type { Request, RequestHandler } from "express";

import { withBody } from "../../middleware/request-body.js";
import type { VerifiedSessionLocals } from "../../middleware/verified-session.js";
import * as service from "./auth.service.js";
import { createAuthClient, createSessionClient, setRememberSession } from "./auth.session.js";

export const register = withBody(registrationSchema, async (input, _request, response) => {
  await service.registerAccount(createAuthClient(), input);
  response.status(202).end();
});

export const login = withBody(loginSchema, async (input, request, response) => {
  const client = createSessionClient(request, response, input.remember);
  const account = await service.signIn(client, input.email, input.password);

  setRememberSession(response, input.remember);
  response.json(account);
});

export const confirmEmail = withBody(verificationSchema, async (input, request, response) => {
  const client = createSessionClient(request, response, false);
  const account = await service.verifyEmail(client, input.email, input.code);

  setRememberSession(response, false);
  response.json(account);
});

export const resendCode = withBody(emailSchema, async (input, _request, response) => {
  await service.resendVerification(createAuthClient(), input.email);
  response.status(202).end();
});

export const forgotPassword = withBody(emailSchema, async (input, _request, response) => {
  await service.startPasswordReset(createAuthClient(), input.email);
  response.status(202).end();
});

export const changePassword = withBody(passwordResetSchema, async (input, _request, response) => {
  await service.resetPassword(createAuthClient(), input);
  response.status(204).end();
});

export const getSession: RequestHandler<Record<string, string>, unknown, unknown, Request["query"], VerifiedSessionLocals> = (
  _request,
  response,
) => {
  response.json(response.locals.session.account);
};

export const logout: RequestHandler = async (request, response) => {
  await service.signOut(createSessionClient(request, response, false));
  setRememberSession(response, false);
  response.status(204).end();
};
