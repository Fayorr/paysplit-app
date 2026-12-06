import {
  splitPreviewInputSchema,
  walletSplitSettingsSchema,
  type BeneficiaryRuleContext,
  type SplitDestination,
  type SplitRuleSettings,
  type SplitRulesOverview,
  type WalletRuleContext,
} from "@paysplit/contracts/split-rules";

import { withBody } from "../../middleware/request-body.js";
import type { VerifiedRequestHandler, VerifiedSessionLocals } from "../../middleware/verified-session.js";
import * as rules from "./split-rule.service.js";

export const overview: VerifiedRequestHandler<SplitRulesOverview> = async (_request, response) => {
  response.json(await rules.overview(response.locals.session));
};

export const preview = withBody<{ amountMinor: number }, VerifiedSessionLocals>(
  splitPreviewInputSchema,
  async ({ amountMinor }, _request, response) => {
    response.json(await rules.preview(response.locals.session, amountMinor));
  },
);

export const getWalletRule: VerifiedRequestHandler<WalletRuleContext> = async (request, response) => {
  response.json(await rules.walletRule(response.locals.session, request.params.id));
};

export const getBeneficiaryRule: VerifiedRequestHandler<BeneficiaryRuleContext> = async (request, response) => {
  response.json(await rules.beneficiaryRule(response.locals.session, request.params.id));
};

export function createDraft(kind: SplitDestination["kind"]) {
  return withBody<SplitRuleSettings, VerifiedSessionLocals>(walletSplitSettingsSchema, async (settings, request, response) => {
    const result = await rules.createDraft(response.locals.session, kind, request.params.id, settings);
    response.status(result.created ? 201 : 200).json(result.rule);
  });
}

export function updateDraft(kind: SplitDestination["kind"]) {
  return withBody<SplitRuleSettings, VerifiedSessionLocals>(walletSplitSettingsSchema, async (settings, request, response) => {
    response.json(await rules.updateDraft(response.locals.session, kind, request.params.id, settings));
  });
}

export function removeDraft(kind: SplitDestination["kind"]): VerifiedRequestHandler {
  return async (request, response) => {
    await rules.removeDraft(response.locals.session, kind, request.params.id);
    response.status(204).end();
  };
}
