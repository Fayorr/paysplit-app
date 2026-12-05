import type { RequestHandler } from "express";

export const getHealth: RequestHandler<object, { status: "ok" }> = (_request, response) => {
  response.json({ status: "ok" });
};
