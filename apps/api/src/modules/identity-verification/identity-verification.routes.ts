import { json, Router } from "express";

import { protectBrowserRequest } from "../../middleware/browser-request.js";
import { requireVerifiedSession } from "../../middleware/verified-session.js";
import { getSandboxAvailability, submitSandboxCheck } from "./identity-verification.controller.js";

export const identityVerificationRouter = Router();

identityVerificationRouter.use(protectBrowserRequest, requireVerifiedSession);
identityVerificationRouter.get("/sandbox", getSandboxAvailability);
identityVerificationRouter.post("/sandbox", json({ limit: "1kb" }), submitSandboxCheck);
