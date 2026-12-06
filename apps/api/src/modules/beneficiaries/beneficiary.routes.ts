import { json, Router } from "express";

import { protectBrowserRequest } from "../../middleware/browser-request.js";
import { requireVerifiedSession } from "../../middleware/verified-session.js";
import * as controller from "./beneficiary.controller.js";

export const beneficiaryRouter = Router();
const parseJson = json({ limit: "8kb" });

beneficiaryRouter.use(protectBrowserRequest, requireVerifiedSession);
beneficiaryRouter.get("/", controller.listBeneficiaries);
beneficiaryRouter.get("/banks", controller.listBanks);
beneficiaryRouter.post("/bank-lookup", parseJson, controller.lookupBank);
beneficiaryRouter.post("/", parseJson, controller.createBeneficiary);
beneficiaryRouter.get("/:id", controller.getBeneficiary);
beneficiaryRouter.put("/:id", parseJson, controller.updateBeneficiary);
beneficiaryRouter.delete("/:id", controller.removeBeneficiary);
