import {
  sandboxCheckSchema,
  type SandboxCheckInput,
  type SandboxVerificationAvailability,
} from "@paysplit/contracts/identity-verification";

import { withBody } from "../../middleware/request-body.js";
import type { VerifiedRequestHandler, VerifiedSessionLocals } from "../../middleware/verified-session.js";
import * as identityVerification from "./identity-verification.service.js";

export const getSandboxAvailability: VerifiedRequestHandler<SandboxVerificationAvailability> = (_request, response) => {
  response.json(identityVerification.getSandboxAvailability());
};

export const submitSandboxCheck = withBody<SandboxCheckInput, VerifiedSessionLocals>(
  sandboxCheckSchema,
  async ({ method }, _request, response) => {
    response.json(await identityVerification.runSandboxCheck(method));
  },
);
