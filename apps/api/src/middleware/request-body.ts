import type { Request, RequestHandler, Response } from "express";
import type { ZodType } from "zod";

import { ApiError } from "./api-errors.js";

export function withBody<T, Locals extends Record<string, unknown> = Record<string, unknown>>(
  schema: ZodType<T>,
  handle: (input: T, request: Request, response: Response<unknown, Locals>) => Promise<void>,
): RequestHandler<Record<string, string>, unknown, unknown, Request["query"], Locals> {
  return async (request, response) => {
    if (!request.is("application/json")) {
      throw new ApiError(415, "Send the request as JSON.");
    }

    const input = schema.safeParse(request.body);
    if (!input.success) {
      throw new ApiError(400, input.error.issues[0]?.message ?? "Check the details and try again.");
    }

    await handle(input.data, request, response);
  };
}
