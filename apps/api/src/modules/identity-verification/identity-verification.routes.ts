import { json, Router } from "express";

import { protectBrowserRequest } from "../../middleware/browser-request.js";
import { requireVerifiedSession } from "../../middleware/verified-session.js";
import {
  getIdentityVerificationProgress, getInternationalVerification, getNigeriaSandboxProgress,
  startInternationalVerification, submitSandboxCheck,
} from "./identity-verification.controller.js";

export const identityVerificationRouter = Router();

identityVerificationRouter.use(protectBrowserRequest, requireVerifiedSession);
identityVerificationRouter.get("/status", getIdentityVerificationProgress);
identityVerificationRouter.get("/sandbox", getNigeriaSandboxProgress);
identityVerificationRouter.post("/sandbox", json({ limit: "1kb" }), submitSandboxCheck);
identityVerificationRouter.get("/international", getInternationalVerification);
identityVerificationRouter.post("/international", startInternationalVerification);
