import { json, Router } from "express";

import { protectBrowserRequest } from "../../middleware/browser-request.js";
import { requireVerifiedSession } from "../../middleware/verified-session.js";
import { getProfile, saveProfile } from "./profile.controller.js";

export const profileRouter = Router();

profileRouter.use(protectBrowserRequest, requireVerifiedSession);
profileRouter.get("/", getProfile);
profileRouter.put("/", json({ limit: "4kb" }), saveProfile);
