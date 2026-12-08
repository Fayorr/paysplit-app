import { createHash } from "node:crypto";

import { z } from "zod";

import { ApiError } from "../../middleware/api-errors.js";

const sandboxOrigin = "https://sandbox.monnify.com";
const reservedAccountsPath = "/api/v2/bank-transfer/reserved-accounts";
const sampleBvn = "21212121212";
const envelopeSchema = z.object({ requestSuccessful: z.literal(true), responseBody: z.unknown() });
const tokenSchema = z.object({ accessToken: z.string().min(1) });

export const transactionReferenceSchema = z.string().max(96).regex(/^MNFY\|[a-z\d|_-]+$/i);
const productSchema = z.object({ type: z.string(), reference: z.string().min(1).max(128) });
const reservationSchema = z.object({ accountReference: z.string(), contractCode: z.string() });
const activeReservationSchema = reservationSchema.extend({
  status: z.literal("ACTIVE"),
  currencyCode: z.literal("NGN"),
  accounts: z.array(z.object({
    accountNumber: z.string().regex(/^\d{10}$/),
    bankName: z.string().trim().min(1).max(160),
  })).min(1),
});
const amountSchema = z.union([z.number().nonnegative(), z.string()]).transform((amount, context) => {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(String(amount));
  const minor = match ? Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0")) : NaN;
  if (!Number.isSafeInteger(minor)) {
    context.addIssue({ code: "custom", message: "Invalid Monnify transaction amount." });
    return z.NEVER;
  }
  return minor;
});

const transactionSchema = z.object({
  transactionReference: transactionReferenceSchema,
  paymentReference: z.string().min(1).max(128),
  paymentStatus: z.string(),
  paymentMethod: z.string(),
  currency: z.string(),
  amountPaid: amountSchema,
  settlementAmount: amountSchema.nullish(),
  product: productSchema,
});

export function monnifySandboxCredentials() {
  const apiKey = process.env.MONNIFY_TEST_API_KEY?.trim();
  const secret = process.env.MONNIFY_TEST_SECRET_KEY?.trim();
  if (!apiKey || !/^MK_TEST_[A-Z0-9]+$/i.test(apiKey) || !secret) {
    throw new ApiError(503, "Monnify sandbox authentication is unavailable.");
  }
  return { apiKey, secret };
}

async function requestMonnify(
  path: string, authorization: string, signal: AbortSignal, method: "GET" | "POST" = "GET", input?: object,
) {
  const response = await fetch(new URL(path, sandboxOrigin), {
    method,
    headers: { Authorization: authorization, ...(input && { "Content-Type": "application/json" }) },
    body: input && JSON.stringify(input),
    redirect: "error",
    signal,
  }).catch(() => {
    throw new ApiError(503, "Monnify sandbox could not be reached.");
  });
  const body = envelopeSchema.safeParse(await response.json().catch(() => null));
  if (!response.ok || !body.success) {
    throw new ApiError(503, "Monnify sandbox could not confirm this request.");
  }
  return body.data.responseBody;
}

async function loginToMonnifySandbox(signal: AbortSignal) {
  const { apiKey, secret } = monnifySandboxCredentials();
  const basic = Buffer.from(`${apiKey}:${secret}`).toString("base64");
  const login = tokenSchema.safeParse(await requestMonnify("/api/v1/auth/login", `Basic ${basic}`, signal, "POST"));
  if (!login.success) throw new ApiError(503, "Monnify sandbox did not return an access token.");
  return `Bearer ${login.data.accessToken}`;
}

function sandboxContractCode() {
  const contractCode = process.env.MONNIFY_TEST_CONTRACT_CODE?.trim();
  if (!contractCode) throw new ApiError(503, "The Monnify sandbox contract is unavailable.");
  return contractCode;
}

function activeSandboxAccount(body: unknown, reference: string, contractCode: string) {
  const reservation = activeReservationSchema.safeParse(body);
  if (!reservation.success || reservation.data.accountReference !== reference || reservation.data.contractCode !== contractCode) {
    throw new ApiError(422, "Select an active NGN account from this Monnify sandbox contract.");
  }

  const [account] = reservation.data.accounts;
  return { reference, bankName: account.bankName, accountLastFour: account.accountNumber.slice(-4) };
}

export async function getMonnifySandboxAccount(reference: string) {
  const contractCode = sandboxContractCode();
  const signal = AbortSignal.timeout(6500);
  const authorization = await loginToMonnifySandbox(signal);
  const body = await requestMonnify(
    `${reservedAccountsPath}/${encodeURIComponent(reference)}`, authorization, signal,
  );
  return activeSandboxAccount(body, reference, contractCode);
}

export async function createMonnifySandboxAccount(userId: string) {
  const contractCode = sandboxContractCode();
  const suffix = createHash("sha256").update(userId).digest("hex").slice(0, 24);
  const reference = `paysplit-sandbox-${suffix}`;
  const authorization = await loginToMonnifySandbox(AbortSignal.timeout(5000));

  let body: unknown;
  try {
    body = await requestMonnify(reservedAccountsPath, authorization, AbortSignal.timeout(6500), "POST", {
      accountReference: reference,
      accountName: "PaySplit Sandbox",
      customerName: "PaySplit Test Customer",
      customerEmail: `${reference}@example.com`,
      currencyCode: "NGN",
      contractCode,
      bvn: sampleBvn,
      getAllAvailableBanks: true,
    });
  } catch (error) {
    // The reservation may already exist or the create response may have been lost.
    // Retry with the same provider reference and use only an active reservation.
    try {
      body = await requestMonnify(`${reservedAccountsPath}/${reference}`, authorization, AbortSignal.timeout(5000));
    } catch {
      throw error;
    }
  }
  return activeSandboxAccount(body, reference, contractCode);
}

export async function getMonnifySandboxTransaction(reference: string) {
  const signal = AbortSignal.timeout(6500);
  const authorization = await loginToMonnifySandbox(signal);
  const body = await requestMonnify(`/api/v2/transactions/${encodeURIComponent(reference)}`, authorization, signal);
  const transaction = transactionSchema.safeParse(body);
  if (!transaction.success) throw new ApiError(503, "Monnify sandbox returned incomplete transaction details.");

  const { product, paymentStatus, paymentMethod, currency } = transaction.data;
  if (paymentStatus === "PAID" && paymentMethod === "ACCOUNT_TRANSFER" && currency === "NGN" && product.type === "RESERVED_ACCOUNT") {
    const contractCode = process.env.MONNIFY_TEST_CONTRACT_CODE?.trim();
    if (!contractCode) throw new ApiError(503, "The Monnify sandbox contract is unavailable.");

    const reservation = reservationSchema.safeParse(await requestMonnify(
      `/api/v2/bank-transfer/reserved-accounts/${encodeURIComponent(product.reference)}`,
      authorization,
      signal,
    ));
    if (!reservation.success) throw new ApiError(503, "Monnify sandbox returned incomplete reserved account details.");
    if (reservation.data.accountReference !== product.reference || reservation.data.contractCode !== contractCode) {
      throw new ApiError(422, "The payment does not match this Monnify sandbox contract.");
    }
  }
  return transaction.data;
}
