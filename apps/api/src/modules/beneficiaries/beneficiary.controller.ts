import {
  bankLookupSchema, createBeneficiarySchema, updateBeneficiarySchema,
} from "@paysplit/contracts/beneficiaries";
import { z } from "zod";

import { listNigerianBanks } from "../../integrations/kora/bank-accounts.js";
import { ApiError } from "../../middleware/api-errors.js";
import { withBody } from "../../middleware/request-body.js";
import type { VerifiedRequestHandler, VerifiedSessionLocals } from "../../middleware/verified-session.js";
import { beneficiaryRepository } from "./beneficiary.repository.js";
import * as beneficiaries from "./beneficiary.service.js";

const uuid = z.uuid();

function beneficiaryId(param: string | string[] | undefined) {
  const id = uuid.safeParse(param);
  if (!id.success) throw new ApiError(404, "Beneficiary not found.");
  return id.data;
}

export const listBeneficiaries: VerifiedRequestHandler = async (_request, response) => {
  response.json(await beneficiaryRepository(response.locals.session).list());
};

export const getBeneficiary: VerifiedRequestHandler = async (request, response) => {
  response.json(await beneficiaryRepository(response.locals.session).find(beneficiaryId(request.params.id)));
};

export const removeBeneficiary: VerifiedRequestHandler = async (request, response) => {
  await beneficiaryRepository(response.locals.session).archive(beneficiaryId(request.params.id));
  response.status(204).end();
};

export const listBanks: VerifiedRequestHandler = async (_request, response) => {
  response.json(await listNigerianBanks());
};

export const lookupBank = withBody<z.output<typeof bankLookupSchema>, VerifiedSessionLocals>(
  bankLookupSchema,
  async (input, _request, response) => {
    const result = await beneficiaries.checkBankAccount(response.locals.session.account.id, input);
    response.json(result);
  },
);

export const createBeneficiary = withBody<z.output<typeof createBeneficiarySchema>, VerifiedSessionLocals>(
  createBeneficiarySchema,
  async (input, _request, response) => {
    const beneficiary = await beneficiaries.createBeneficiary(response.locals.session, input);
    response.status(201).json(beneficiary);
  },
);

export const updateBeneficiary = withBody<z.output<typeof updateBeneficiarySchema>, VerifiedSessionLocals>(
  updateBeneficiarySchema,
  async (input, request, response) => {
    const beneficiary = await beneficiaries.updateBeneficiary(response.locals.session, beneficiaryId(request.params.id), input);
    response.json(beneficiary);
  },
);
