import type {
  BankLookup, createBeneficiarySchema, updateBeneficiarySchema,
} from "@paysplit/contracts/beneficiaries";
import type { z } from "zod";

import { resolveNigerianAccount } from "../../integrations/kora/bank-accounts.js";
import type { VerifiedSessionLocals } from "../../middleware/verified-session.js";
import { issueBankConfirmation, readBankConfirmation } from "./bank-confirmation.js";
import { beneficiaryRepository } from "./beneficiary.repository.js";

type Session = VerifiedSessionLocals["session"];
type NewBeneficiary = z.output<typeof createBeneficiarySchema>;
type BeneficiaryUpdate = z.output<typeof updateBeneficiarySchema>;

function checkedAccount(userId: string, input: NewBeneficiary["bankAccount"]) {
  const result = readBankConfirmation(userId, input, input.confirmation);
  return {
    bank_code: input.bankCode,
    account_number: input.accountNumber,
    bank_name: result.bankName,
    account_name: result.accountName,
  };
}

export async function checkBankAccount(userId: string, input: BankLookup) {
  const resolved = await resolveNigerianAccount(input);
  return { ...resolved, confirmation: issueBankConfirmation(userId, input, resolved) };
}

export function createBeneficiary(session: Session, input: NewBeneficiary) {
  const { id, bankAccount, ...settings } = input;
  return beneficiaryRepository(session).insert(id, settings, checkedAccount(session.account.id, bankAccount));
}

export function updateBeneficiary(session: Session, id: string, input: BeneficiaryUpdate) {
  const { bankAccount, ...settings } = input;
  const bank = bankAccount && checkedAccount(session.account.id, bankAccount);
  return beneficiaryRepository(session).update(id, settings, bank);
}
