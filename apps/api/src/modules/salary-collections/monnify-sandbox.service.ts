import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

import { getMonnifySandboxTransaction, monnifySandboxCredentials, transactionReferenceSchema } from "../../integrations/monnify/sandbox.js";
import { createSupabaseServiceClient } from "../../lib/supabase-service-client.js";
import { ApiError } from "../../middleware/api-errors.js";
import { creditConfirmedSalary } from "../salary-intake/salary-intake.service.js";

const notificationSchema = z.object({ eventType: z.string().min(1), eventData: z.unknown().optional() });
const collectionSchema = z.object({ transactionReference: transactionReferenceSchema });

export function checkMonnifyWebhookToken(token: string) {
  const expected = process.env.MONNIFY_TEST_WEBHOOK_TOKEN?.trim() ?? "";
  const hexToken = /^[a-f\d]{64}$/;
  if (!hexToken.test(expected) || !hexToken.test(token) ||
      !timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(token, "hex"))) {
    throw new ApiError(404, "This endpoint does not exist.");
  }
}

export async function confirmMonnifySandboxCollection(raw: Buffer, signature: string | undefined) {
  // Sandbox deliveries can be unsigned. The callback token limits intake, and
  // only the authenticated Monnify transaction lookup supplies receipt fields.
  if (signature !== undefined) {
    const expected = createHmac("sha512", monnifySandboxCredentials().secret).update(raw).digest();
    if (!/^[a-f\d]{128}$/i.test(signature) || !timingSafeEqual(expected, Buffer.from(signature, "hex"))) {
      throw new ApiError(401, "The Monnify webhook signature is invalid.");
    }
  }

  let payload: unknown;
  try {
    payload = JSON.parse(raw.toString("utf8"));
  } catch {
    throw new ApiError(400, "Send valid JSON.");
  }
  const notification = notificationSchema.safeParse(payload);
  if (!notification.success) throw new ApiError(400, "Invalid Monnify notification.");
  if (notification.data.eventType !== "SUCCESSFUL_TRANSACTION") return null;

  const collection = collectionSchema.safeParse(notification.data.eventData);
  if (!collection.success) throw new ApiError(400, "Invalid Monnify transaction reference.");
  const reference = collection.data.transactionReference;
  const transaction = await getMonnifySandboxTransaction(reference);

  if (transaction.transactionReference !== reference || transaction.paymentStatus !== "PAID") {
    throw new ApiError(503, "Monnify sandbox has not confirmed this payment.");
  }
  const reserved = transaction.product.type === "RESERVED_ACCOUNT" && transaction.paymentMethod === "ACCOUNT_TRANSFER";
  const card = transaction.product.type !== "RESERVED_ACCOUNT" && transaction.paymentMethod === "CARD";
  if (transaction.currency !== "NGN" || transaction.amountPaid <= 0 || (!reserved && !card)) return null;

  return {
    transaction_reference: reference,
    payment_reference: transaction.paymentReference,
    kind: reserved ? "reserved_account" as const : "card_checkout" as const,
    account_reference: reserved ? transaction.product.reference : null,
    amount_paid_minor: transaction.amountPaid,
    settlement_minor: transaction.settlementAmount ?? null,
  };
}

export async function recordMonnifySandboxCollection(raw: Buffer, signature?: string) {
  const receipt = await confirmMonnifySandboxCollection(raw, signature);
  if (!receipt) return;

  const { error } = await createSupabaseServiceClient().from("monnify_sandbox_collections").upsert(receipt, {
    onConflict: "transaction_reference",
    ignoreDuplicates: true,
  });
  if (error) throw new ApiError(503, "Could not record the confirmed Monnify sandbox payment.");
  if (receipt.kind !== "reserved_account") return;

  // A confirmed payment into a customer's reserved account is salary: credit it and start the split.
  const { data: account, error: accountError } = await createSupabaseServiceClient().from("monnify_sandbox_accounts")
    .select("user_id").eq("account_reference", receipt.account_reference).maybeSingle();
  if (accountError) throw new ApiError(503, "Could not match the Monnify payment to a customer.");
  if (!account) return;
  await creditConfirmedSalary({
    userId: account.user_id, providerReference: receipt.transaction_reference,
    amountMinor: receipt.amount_paid_minor, source: "monnify",
  });
}
