import { json, Router } from "express";

import { rateLimit } from "../../middleware/rate-limit.js";
import { protectBrowserRequest } from "../../middleware/browser-request.js";
import { requireVerifiedSession } from "../../middleware/verified-session.js";
import * as controller from "./auth.controller.js";

export const authRouter = Router();
// Credential and code endpoints are the brute-force surface: 20 attempts a minute per IP.
const credentialLimit = rateLimit({ name: "auth", windowMs: 60_000, max: 20 });

authRouter.use(protectBrowserRequest, json({ limit: "8kb" }));
authRouter.post("/sign-up", credentialLimit, controller.register);
authRouter.post("/sign-in", credentialLimit, controller.login);
authRouter.post("/verify-email", credentialLimit, controller.confirmEmail);
authRouter.post("/resend-code", credentialLimit, controller.resendCode);
authRouter.post("/forgot-password", credentialLimit, controller.forgotPassword);
authRouter.post("/reset-password", credentialLimit, controller.changePassword);
authRouter.get("/session", requireVerifiedSession, controller.getSession);
authRouter.post("/sign-out", controller.logout);
