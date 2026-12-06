import { json, Router } from "express";

import { protectBrowserRequest } from "../../middleware/browser-request.js";
import { requireVerifiedSession } from "../../middleware/verified-session.js";
import { createWallet, getWallet, listWallets, updateWallet } from "./wallet.controller.js";

export const walletRouter = Router();
const walletBody = json({ limit: "8kb" });

walletRouter.use(protectBrowserRequest, requireVerifiedSession);
walletRouter.get("/", listWallets);
walletRouter.post("/", walletBody, createWallet);
walletRouter.get("/:id", getWallet);
walletRouter.put("/:id", walletBody, updateWallet);
