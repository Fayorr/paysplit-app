import express from "express";

import { apiErrorHandler, notFound } from "./middleware/api-errors.js";
import { healthRouter } from "./modules/health/health.routes.js";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.use("/health", healthRouter);
  app.use(notFound);
  app.use(apiErrorHandler);

  return app;
}
