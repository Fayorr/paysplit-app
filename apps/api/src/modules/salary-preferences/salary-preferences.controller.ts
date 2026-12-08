import {
  salaryIncomeSchema, salaryPreferencesInputSchema, type SalaryIncome, type SalaryPreferences, type SalaryPreferencesInput,
} from "@paysplit/contracts/salary-preferences";

import { withBody } from "../../middleware/request-body.js";
import type { VerifiedRequestHandler, VerifiedSessionLocals } from "../../middleware/verified-session.js";
import * as preferences from "./salary-preferences.service.js";

export const getSalaryPreferences: VerifiedRequestHandler<SalaryPreferences> = async (_request, response) => {
  const { account, client } = response.locals.session;
  const expectedPayday = await preferences.getExpectedPayday(client, account.id);

  response.json({ expectedPayday });
};

export const saveSalaryPreferences = withBody<SalaryPreferencesInput, VerifiedSessionLocals>(
  salaryPreferencesInputSchema,
  async (input, _request, response) => {
    const { account, client } = response.locals.session;
    const expectedPayday = await preferences.saveExpectedPayday(client, account.id, input);

    response.json({ expectedPayday });
  },
);

export const getSalaryIncome: VerifiedRequestHandler<SalaryIncome> = async (_request, response) => {
  const { account, client } = response.locals.session;
  response.json(await preferences.getSalaryIncome(client, account.id));
};

export const saveSalaryIncome = withBody<SalaryIncome, VerifiedSessionLocals>(
  salaryIncomeSchema,
  async (income, _request, response) => {
    const { account, client } = response.locals.session;
    response.json(await preferences.saveSalaryIncome(client, account.id, income));
  },
);
