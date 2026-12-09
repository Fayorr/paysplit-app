import { createHash, timingSafeEqual } from "node:crypto";

import type { PaydayRunSummary } from "@paysplit/contracts/admin";
import { Router, type RequestHandler } from "express";

import { ApiError } from "../../middleware/api-errors.js";
import { runPaydayAutomation } from "./payday-run.service.js";

function digest(value: string) {
  return createHash("sha256").update(value).digest();
}

/** Compares the bearer token in constant time. Hashing first keeps the comparison length-independent. */
export function isCronAuthorized(header: string | undefined, secret: string) {
  const token = header?.match(/^Bearer\s+(\S+)$/i)?.[1] ?? "";
  return timingSafeEqual(digest(token), digest(secret));
}

const requireCronSecret: RequestHandler = (request, response, next) => {
  const secret = process.env.PAYDAY_CRON_SECRET?.trim();
  // Unset: the endpoint does not exist, so it cannot be probed.
  if (!secret) throw new ApiError(404, "This endpoint does not exist.");
  if (!isCronAuthorized(request.get("authorization"), secret)) {
    throw new ApiError(401, "A valid payday cron token is required.");
  }
  response.set("Cache-Control", "no-store");
  next();
};

export const internalRouter = Router();

internalRouter.post("/payday-runs", requireCronSecret, async (_request, response) => {
  const summary: PaydayRunSummary = await runPaydayAutomation();
  response.json(summary);
});
