import type { RequestHandler } from "express";

import { ApiError } from "./api-errors.js";

export const protectBrowserRequest: RequestHandler = (request, response, next) => {
  response.set("Cache-Control", "private, no-store");

  if (request.method !== "GET" && request.method !== "HEAD") {
    const webOrigin = (process.env.WEB_ORIGIN ?? "http://localhost:3000").trim().replace(/\/+$/, "");
    if (request.get("origin") !== webOrigin) {
      throw new ApiError(403, "This request must come from the PaySplit web app.");
    }
  }

  next();
};
