import express from "express";

import { docsRouter } from "./docs/docs.routes.js";
import { apiErrorHandler, notFound } from "./middleware/api-errors.js";
import { adminRouter } from "./modules/admin/admin.routes.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { beneficiaryRouter } from "./modules/beneficiaries/beneficiary.routes.js";
import { healthRouter } from "./modules/health/health.routes.js";
import { identityVerificationRouter } from "./modules/identity-verification/identity-verification.routes.js";
import { sandboxLedgerRouter } from "./modules/monnify-sandbox/sandbox-ledger.routes.js";
import { profileRouter } from "./modules/profile/profile.routes.js";
import { internalRouter } from "./modules/payday-runs/payday-run.routes.js";
import { monnifySandboxRouter } from "./modules/salary-collections/monnify-sandbox.routes.js";
import { salaryPreferencesRouter } from "./modules/salary-preferences/salary-preferences.routes.js";
import { splitRulesRouter } from "./modules/split-rules/split-rule.routes.js";
import { walletRouter } from "./modules/wallets/wallet.routes.js";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  // Render terminates TLS in front of the API; the client IP is needed for rate limiting.
  app.set("trust proxy", 1);
  app.use("/health", healthRouter);
  app.use("/docs", docsRouter);
  app.use("/auth", authRouter);
  app.use("/profile", profileRouter);
  app.use("/admin", adminRouter);
  app.use("/internal", internalRouter);
  app.use("/webhooks/monnify", monnifySandboxRouter);
  app.use("/monnify-sandbox", sandboxLedgerRouter);
  app.use("/identity-verification", identityVerificationRouter);
  app.use("/salary-preferences", salaryPreferencesRouter);
  app.use("/wallets", walletRouter);
  app.use("/beneficiaries", beneficiaryRouter);
  app.use("/split-rules", splitRulesRouter);
  app.use(notFound);
  app.use(apiErrorHandler);

  return app;
}
