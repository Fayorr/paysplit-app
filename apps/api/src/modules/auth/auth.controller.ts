import {
  emailSchema,
  loginSchema,
  passwordResetSchema,
  registrationSchema,
  verificationSchema,
} from "@paysplit/contracts/auth";
import type { RequestHandler } from "express";

import { withBody } from "../../middleware/request-body.js";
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

export const getSession: RequestHandler = async (request, response) => {
  const account = await service.getAccount(createSessionClient(request, response));
  response.json(account);
};

export const logout: RequestHandler = async (request, response) => {
  await service.signOut(createSessionClient(request, response, false));
  setRememberSession(response, false);
  response.status(204).end();
};
