import { json, Router } from "express";

import { protectBrowserRequest } from "../../middleware/browser-request.js";
import { requireVerifiedSession } from "../../middleware/verified-session.js";
import * as rules from "./split-rule.controller.js";

export const splitRulesRouter = Router();
const ruleBody = json({ limit: "4kb" });

splitRulesRouter.use(protectBrowserRequest, requireVerifiedSession);
splitRulesRouter.get("/", rules.overview);
splitRulesRouter.post("/preview", ruleBody, rules.preview);
splitRulesRouter.get("/wallets/:id", rules.getWalletRule);
splitRulesRouter.post("/wallets/:id", ruleBody, rules.createDraft("wallet"));
splitRulesRouter.put("/wallets/:id", ruleBody, rules.updateRule("wallet"));
splitRulesRouter.put("/wallets/:id/status", ruleBody, rules.setStatus("wallet"));
splitRulesRouter.delete("/wallets/:id", rules.removeRule("wallet"));
splitRulesRouter.get("/beneficiaries/:id", rules.getBeneficiaryRule);
splitRulesRouter.post("/beneficiaries/:id", ruleBody, rules.createDraft("beneficiary"));
splitRulesRouter.put("/beneficiaries/:id", ruleBody, rules.updateRule("beneficiary"));
splitRulesRouter.put("/beneficiaries/:id/status", ruleBody, rules.setStatus("beneficiary"));
splitRulesRouter.delete("/beneficiaries/:id", rules.removeRule("beneficiary"));
