import type { ErrorRequestHandler, RequestHandler } from "express";

import type { ApiErrorBody } from "../types/http.js";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code?: string,
  ) {
    super(message);
  }
}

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

  if (error instanceof ApiError) {
    response.status(error.status).json({ error: error.message, code: error.code });
    return;
  }

  if (error instanceof SyntaxError && "status" in error && error.status === 400) {
    response.status(400).json({ error: "Send valid JSON." });
    return;
  }

  if (error instanceof Error && "status" in error && error.status === 413) {
    response.status(413).json({ error: "The request is too large." });
    return;
  }

  console.error("Unhandled API error", error instanceof Error ? error.name : "");
  response.status(500).json({ error: "Something went wrong. Please try again." });
};
