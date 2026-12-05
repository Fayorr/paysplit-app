import { json, Router } from "express";

import { protectAuthRequest } from "../../middleware/auth-request.js";
import * as controller from "./auth.controller.js";

export const authRouter = Router();

authRouter.use(protectAuthRequest, json({ limit: "8kb" }));
authRouter.post("/sign-up", controller.register);
authRouter.post("/sign-in", controller.login);
authRouter.post("/verify-email", controller.confirmEmail);
authRouter.post("/resend-code", controller.resendCode);
authRouter.post("/forgot-password", controller.forgotPassword);
authRouter.post("/reset-password", controller.changePassword);
authRouter.get("/session", controller.getSession);
authRouter.post("/sign-out", controller.logout);
