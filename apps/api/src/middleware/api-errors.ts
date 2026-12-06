import type { ErrorRequestHandler, RequestHandler } from "express";

import type { ApiErrorBody } from "../types/http.js";

export const notFound: RequestHandler<object, ApiErrorBody> = (_request, response) => {
  response.status(404).json({ error: "This endpoint does not exist." });
};

export const apiErrorHandler: ErrorRequestHandler<object, ApiErrorBody> = (
  error: unknown,
  _request,
  response,
  next,
) => {
  if (response.headersSent) {
    next(error);
    return;
  }

  console.error("Unhandled API error", error instanceof Error ? error.name : "");
  response.status(500).json({ error: "Something went wrong. Please try again." });
};
