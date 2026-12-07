import type { RequestHandler } from "express";

import { ApiError } from "../../middleware/api-errors.js";
import { checkMonnifyWebhookToken, recordMonnifySandboxCollection } from "./monnify-sandbox.service.js";

export const requireMonnifyWebhookToken: RequestHandler<{ token: string }> = (request, response, next) => {
  response.setHeader("Cache-Control", "no-store");
  checkMonnifyWebhookToken(request.params.token);
  next();
};

export const receiveMonnifySandboxCollection: RequestHandler<{ token: string }> = async (request, response) => {
  if (!Buffer.isBuffer(request.body)) throw new ApiError(415, "Send the request as JSON.");
  await recordMonnifySandboxCollection(request.body, request.get("monnify-signature"));
  response.sendStatus(200);
};
