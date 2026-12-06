import { createHmac, timingSafeEqual } from "node:crypto";
import type { BankLookup } from "@paysplit/contracts/beneficiaries";
import { z } from "zod";

import { ApiError } from "../../middleware/api-errors.js";

const confirmationPayload = z.object({
  expiresAt: z.number(),
  bankName: z.string().min(1).max(160),
  accountName: z.string().min(1).max(160),
});
type ResolvedAccount = Omit<z.infer<typeof confirmationPayload>, "expiresAt">;
const lifetime = 10 * 60 * 1000;

function signature(userId: string, input: BankLookup, payload: string) {
  const key = process.env.BENEFICIARY_LOOKUP_SECRET;
  if (!key || !/^[\da-f]{64}$/i.test(key)) {
    throw new ApiError(503, "PaySplit is temporarily unable to verify bank details.");
  }

  return createHmac("sha256", Buffer.from(key, "hex"))
    .update(JSON.stringify([userId, input.bankCode, input.accountNumber, payload]))
    .digest();
}

export function issueBankConfirmation(userId: string, input: BankLookup, account: ResolvedAccount) {
  const payload = Buffer.from(JSON.stringify({ ...account, expiresAt: Date.now() + lifetime })).toString("base64url");
  return `${payload}.${signature(userId, input, payload).toString("base64url")}`;
}

export function readBankConfirmation(userId: string, input: BankLookup, confirmation: string): ResolvedAccount {
  const invalid = new ApiError(422, "Verify the bank details again before saving.", "BANK_CHECK_REQUIRED");
  const [payload, signed, extra] = confirmation.split(".");
  if (!payload || !signed || extra !== undefined) throw invalid;

  const expected = signature(userId, input, payload);
  const provided = Buffer.from(signed, "base64url");
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) throw invalid;

  try {
    const { expiresAt, bankName, accountName } = confirmationPayload.parse(
      JSON.parse(Buffer.from(payload, "base64url").toString()),
    );
    if (expiresAt > Date.now()) return { bankName, accountName };
  } catch {
    throw invalid;
  }

  throw invalid;
}
