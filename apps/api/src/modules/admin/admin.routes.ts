import { json, Router } from "express";

import { protectBrowserRequest } from "../../middleware/browser-request.js";
import { requireSandboxAdmin } from "../../middleware/sandbox-access.js";
import { requireVerifiedSession } from "../../middleware/verified-session.js";
import * as controller from "./admin.controller.js";

export const adminRouter = Router();

adminRouter.use(protectBrowserRequest, requireVerifiedSession, requireSandboxAdmin);
adminRouter.get("/session", controller.session);
adminRouter.get("/overview", controller.overview);
adminRouter.get("/users/:id", controller.user);
adminRouter.get("/users/:id/sandbox", controller.sandbox);
adminRouter.post("/users/:id/sandbox/account", controller.setupSandbox);
adminRouter.post("/users/:id/sandbox/deposits", json({ limit: "4kb" }), controller.fundSandbox);
adminRouter.post("/payday-runs", controller.paydayRun);
adminRouter.get("/pay-ins", controller.payIns);
adminRouter.get("/audit", controller.auditLog);
adminRouter.get("/users/:id/ledger", controller.ledgerCheck);
adminRouter.put("/settings", json({ limit: "4kb" }), controller.settings);
