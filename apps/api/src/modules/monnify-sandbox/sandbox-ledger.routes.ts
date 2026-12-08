import { json, Router } from "express";

import { protectBrowserRequest } from "../../middleware/browser-request.js";
import { requireSandboxAdmin } from "../../middleware/sandbox-access.js";
import { requireVerifiedSession } from "../../middleware/verified-session.js";
import * as controller from "./sandbox-ledger.controller.js";

export const sandboxLedgerRouter = Router();
const parseJson = json({ limit: "4kb" });

sandboxLedgerRouter.use(protectBrowserRequest, requireVerifiedSession);
sandboxLedgerRouter.get("/", controller.getOverview);
sandboxLedgerRouter.get("/activity", controller.getActivity);
sandboxLedgerRouter.get("/insights", controller.getInsights);
sandboxLedgerRouter.post(["/admin/account", "/admin/deposits"], requireSandboxAdmin, controller.rejectUnscopedFunding);
sandboxLedgerRouter.post("/disbursements", parseJson, controller.recordDisbursement);
sandboxLedgerRouter.get("/splits/review", controller.reviewSplit);
sandboxLedgerRouter.post("/splits", parseJson, controller.confirmSplit);
