import { json, Router } from "express";

import { protectBrowserRequest } from "../../middleware/browser-request.js";
import { requireVerifiedSession } from "../../middleware/verified-session.js";
import * as rules from "./split-rule.controller.js";

export const splitRulesRouter = Router();
const ruleBody = json({ limit: "4kb" });

splitRulesRouter.use(protectBrowserRequest, requireVerifiedSession);
splitRulesRouter.get("/", rules.overview);
splitRulesRouter.get("/wallets/:walletId", rules.getWalletRule);
splitRulesRouter.post("/wallets/:walletId", ruleBody, rules.createDraft);
splitRulesRouter.put("/wallets/:walletId", ruleBody, rules.updateDraft);
