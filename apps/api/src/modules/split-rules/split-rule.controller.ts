import {
  walletSplitSettingsSchema,
  type SplitRulesOverview,
  type WalletRuleContext,
  type WalletSplitSettings,
} from "@paysplit/contracts/split-rules";

import { withBody } from "../../middleware/request-body.js";
import type { VerifiedRequestHandler, VerifiedSessionLocals } from "../../middleware/verified-session.js";
import * as rules from "./split-rule.service.js";

export const overview: VerifiedRequestHandler<SplitRulesOverview> = async (_request, response) => {
  response.json(await rules.overview(response.locals.session));
};

export const getWalletRule: VerifiedRequestHandler<WalletRuleContext> = async (request, response) => {
  response.json(await rules.walletRule(response.locals.session, request.params.walletId));
};

export const createDraft = withBody<WalletSplitSettings, VerifiedSessionLocals>(
  walletSplitSettingsSchema,
  async (settings, request, response) => {
    const result = await rules.createDraft(response.locals.session, request.params.walletId, settings);
    response.status(result.created ? 201 : 200).json(result.rule);
  },
);

export const updateDraft = withBody<WalletSplitSettings, VerifiedSessionLocals>(
  walletSplitSettingsSchema,
  async (settings, request, response) => {
    response.json(await rules.updateDraft(response.locals.session, request.params.walletId, settings));
  },
);
