import { json, Router } from "express";

import { rateLimit } from "../../middleware/rate-limit.js";
import { protectBrowserRequest } from "../../middleware/browser-request.js";
import { requireSandboxAdmin } from "../../middleware/sandbox-access.js";
import { requireVerifiedSession } from "../../middleware/verified-session.js";
import * as controller from "./sandbox-ledger.controller.js";

export const sandboxLedgerRouter = Router();
const parseJson = json({ limit: "4kb" });
const moneyLimit = rateLimit({ name: "money", windowMs: 60_000, max: 30 });
const downloadLimit = rateLimit({ name: "downloads", windowMs: 60_000, max: 20 });

sandboxLedgerRouter.use(protectBrowserRequest, requireVerifiedSession);
sandboxLedgerRouter.get("/", controller.getOverview);
sandboxLedgerRouter.get("/activity", controller.getActivity);
sandboxLedgerRouter.get("/insights", controller.getInsights);
sandboxLedgerRouter.post(["/admin/account", "/admin/deposits"], requireSandboxAdmin, controller.rejectUnscopedFunding);
sandboxLedgerRouter.post("/disbursements", moneyLimit, parseJson, controller.recordDisbursement);
sandboxLedgerRouter.get("/splits/review", controller.reviewSplit);
sandboxLedgerRouter.post("/splits", moneyLimit, parseJson, controller.confirmSplit);
sandboxLedgerRouter.get("/transfers", controller.listBeneficiaryTransfers);
sandboxLedgerRouter.get("/transfers/:id", controller.getBeneficiaryTransfer);
sandboxLedgerRouter.post("/transfers/:id/retry", moneyLimit, controller.retryBeneficiaryTransfer);
sandboxLedgerRouter.post("/transfers/:id/return", moneyLimit, controller.returnBeneficiaryTransfer);
sandboxLedgerRouter.get("/statement", downloadLimit, controller.downloadStatement);
sandboxLedgerRouter.get("/receipts/:id", downloadLimit, controller.downloadReceipt);
sandboxLedgerRouter.get("/notifications", controller.getNotificationPreferences);
sandboxLedgerRouter.put("/notifications", parseJson, controller.putNotificationPreferences);
