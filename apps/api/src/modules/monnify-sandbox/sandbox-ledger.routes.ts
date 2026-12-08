import { json, Router } from "express";

import { protectBrowserRequest } from "../../middleware/browser-request.js";
import { requireVerifiedSession } from "../../middleware/verified-session.js";
import * as controller from "./sandbox-ledger.controller.js";

export const sandboxLedgerRouter = Router();
const parseJson = json({ limit: "4kb" });

sandboxLedgerRouter.use(protectBrowserRequest, requireVerifiedSession);
sandboxLedgerRouter.get("/", controller.getOverview);
sandboxLedgerRouter.post("/admin/account", parseJson, controller.linkAccount);
sandboxLedgerRouter.post("/admin/deposits", parseJson, controller.recordDeposit);
sandboxLedgerRouter.post("/disbursements", parseJson, controller.recordDisbursement);
