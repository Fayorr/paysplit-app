import express from "express";

import { apiErrorHandler, notFound } from "./middleware/api-errors.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { healthRouter } from "./modules/health/health.routes.js";
import { profileRouter } from "./modules/profile/profile.routes.js";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.use("/health", healthRouter);
  app.use("/auth", authRouter);
  app.use("/profile", profileRouter);
  app.use(notFound);
  app.use(apiErrorHandler);

  return app;
}
