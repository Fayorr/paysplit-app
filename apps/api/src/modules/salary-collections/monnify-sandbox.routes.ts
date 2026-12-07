import { raw, Router } from "express";

import { receiveMonnifySandboxCollection, requireMonnifyWebhookToken } from "./monnify-sandbox.controller.js";

export const monnifySandboxRouter = Router();

monnifySandboxRouter.post(
  "/sandbox/:token",
  requireMonnifyWebhookToken,
  raw({ type: "application/json", limit: "64kb", inflate: false }),
  receiveMonnifySandboxCollection,
);
