import { json, Router } from "express";

import { protectBrowserRequest } from "../../middleware/browser-request.js";
import { requireLocalAdmin } from "../../middleware/local-admin.js";
import { requireVerifiedSession } from "../../middleware/verified-session.js";
import * as controller from "./admin.controller.js";

export const adminRouter = Router();

adminRouter.use(protectBrowserRequest, requireVerifiedSession, requireLocalAdmin);
adminRouter.get("/session", controller.session);
adminRouter.get("/overview", controller.overview);
adminRouter.get("/users/:id", controller.user);
adminRouter.put("/settings", json({ limit: "4kb" }), controller.settings);
