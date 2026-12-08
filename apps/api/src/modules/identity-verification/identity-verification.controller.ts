import {
  sandboxCheckSchema,
  type SandboxCheckInput,
} from "@paysplit/contracts/identity-verification";

import { withBody } from "../../middleware/request-body.js";
import type { VerifiedRequestHandler, VerifiedSessionLocals } from "../../middleware/verified-session.js";
import * as identityVerification from "./identity-verification.service.js";
import { internationalVerification } from "./international-verification.service.js";

export const getNigeriaSandboxProgress: VerifiedRequestHandler = async (_request, response) => {
  const { session } = response.locals;
  await identityVerification.getVerificationCountry(session, "nigeria");
  response.json(await identityVerification.getNigeriaSandboxProgress(session.account.id));
};

export const getIdentityVerificationProgress: VerifiedRequestHandler = async (_request, response) => {
  response.json(await identityVerification.getIdentityVerificationProgress(response.locals.session));
};

export const submitSandboxCheck = withBody<SandboxCheckInput, VerifiedSessionLocals>(
  sandboxCheckSchema,
  async (input, _request, response) => {
    const { session } = response.locals;
    await identityVerification.getVerificationCountry(session, "nigeria");
    response.json(await identityVerification.runNigeriaSandboxStep(session.account.id, input));
  },
);

export const getInternationalVerification: VerifiedRequestHandler = async (_request, response) => {
  const { session } = response.locals;
  const country = await identityVerification.getVerificationCountry(session, "international");
  response.json(await internationalVerification(session.account.id, country));
};

export const startInternationalVerification: VerifiedRequestHandler = async (_request, response) => {
  const { session } = response.locals;
  const country = await identityVerification.getVerificationCountry(session, "international");
  response.json(await internationalVerification(session.account.id, country, true));
};
