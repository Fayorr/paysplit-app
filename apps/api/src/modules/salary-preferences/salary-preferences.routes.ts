import { json, Router } from "express";

import { protectBrowserRequest } from "../../middleware/browser-request.js";
import { requireVerifiedSession } from "../../middleware/verified-session.js";
import { getSalaryPreferences, saveSalaryPreferences } from "./salary-preferences.controller.js";

export const salaryPreferencesRouter = Router();

salaryPreferencesRouter.use(protectBrowserRequest, requireVerifiedSession);
salaryPreferencesRouter.get("/", getSalaryPreferences);
salaryPreferencesRouter.put("/", json({ limit: "4kb" }), saveSalaryPreferences);
