import type { RequestHandler } from "express";

import { ApiError } from "./api-errors.js";

type Bucket = { count: number; resetAt: number };

/**
 * Fixed-window limiter keyed by client IP (and the route group). In-memory is enough for a single
 * Render instance; a multi-instance deployment would move the counters to a shared store.
 */
export function rateLimit(options: { name: string; windowMs: number; max: number }): RequestHandler {
  const buckets = new Map<string, Bucket>();
  setInterval(() => {
    const now = Date.now();
    for (const [key, bucket] of buckets) if (bucket.resetAt <= now) buckets.delete(key);
  }, options.windowMs).unref();

  return (request, response, next) => {
    const now = Date.now();
    const key = `${options.name}:${request.ip ?? "unknown"}`;
    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + options.windowMs };
      buckets.set(key, bucket);
    }
    bucket.count += 1;
    response.setHeader("RateLimit-Limit", String(options.max));
    response.setHeader("RateLimit-Remaining", String(Math.max(options.max - bucket.count, 0)));
    if (bucket.count > options.max) {
      response.setHeader("Retry-After", String(Math.ceil((bucket.resetAt - now) / 1000)));
      next(new ApiError(429, "Too many requests. Please wait a moment and try again.", "RATE_LIMITED"));
      return;
    }
    next();
  };
}
