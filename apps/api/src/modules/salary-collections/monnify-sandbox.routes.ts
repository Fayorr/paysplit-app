import { raw, Router } from "express";

import { rateLimit } from "../../middleware/rate-limit.js";
import { receiveMonnifySandboxCollection, requireMonnifyWebhookToken } from "./monnify-sandbox.controller.js";

export const monnifySandboxRouter = Router();

monnifySandboxRouter.post(
  "/sandbox/:token",
  rateLimit({ name: "webhooks", windowMs: 60_000, max: 120 }),
  requireMonnifyWebhookToken,
  raw({ type: "application/json", limit: "64kb", inflate: false }),
  receiveMonnifySandboxCollection,
);
