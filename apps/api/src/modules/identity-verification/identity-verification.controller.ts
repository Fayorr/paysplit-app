import {
  sandboxCheckSchema,
  type SandboxCheckInput,
  type SandboxVerificationAvailability,
} from "@paysplit/contracts/identity-verification";

import { withBody } from "../../middleware/request-body.js";
import type { VerifiedRequestHandler, VerifiedSessionLocals } from "../../middleware/verified-session.js";
import * as identityVerification from "./identity-verification.service.js";
import { internationalVerification } from "./international-verification.service.js";

export const getSandboxAvailability: VerifiedRequestHandler<SandboxVerificationAvailability> = async (_request, response) => {
  await identityVerification.getVerificationCountry(response.locals.session, "nigeria");
  response.json(identityVerification.getSandboxAvailability());
};

export const submitSandboxCheck = withBody<SandboxCheckInput, VerifiedSessionLocals>(
  sandboxCheckSchema,
  async (input, _request, response) => {
    await identityVerification.getVerificationCountry(response.locals.session, "nigeria");
    response.json(await identityVerification.runSandboxCheck(input.method, "number" in input ? input.number : undefined));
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
