import { adminProfileSchema } from "@paysplit/contracts/admin";
import {
  emailSchema, loginSchema, passwordResetSchema, registrationSchema, verificationSchema,
} from "@paysplit/contracts/auth";
import { bankLookupSchema, createBeneficiarySchema, updateBeneficiarySchema } from "@paysplit/contracts/beneficiaries";
import { sandboxCheckSchema } from "@paysplit/contracts/identity-verification";
import {
  notificationPreferencesSchema, sandboxDepositSchema, sandboxDisbursementSchema, sandboxSplitConfirmationSchema,
  transferStatuses,
} from "@paysplit/contracts/monnify-sandbox";
import { profileInputSchema } from "@paysplit/contracts/profile";
import { salaryIncomeSchema, salaryPreferencesInputSchema } from "@paysplit/contracts/salary-preferences";
import { splitPreviewInputSchema, splitRuleStatusSchema, walletSplitSettingsSchema } from "@paysplit/contracts/split-rules";
import { createWalletSchema, walletSettingsSchema } from "@paysplit/contracts/wallets";
import { z, type ZodType } from "zod";

/**
 * OpenAPI 3.1 description of the PaySplit API, served at /docs/openapi.json.
 *
 * Request bodies are generated from the same Zod schemas the controllers validate with
 * (packages/contracts), so the documented input cannot drift from what the API accepts.
 * Response shapes mirror the TypeScript types in packages/contracts.
 */

type Schema = Record<string, unknown>;

/** JSON Schema for a request body, as the API parses it (input side of transforms and defaults). */
function input(schema: ZodType): Schema {
  const { $schema: _ignored, ...json } = z.toJSONSchema(schema, { io: "input", unrepresentable: "any" }) as Schema;
  return json;
}

const ref = (name: string): Schema => ({ $ref: `#/components/schemas/${name}` });
const arrayOf = (items: Schema): Schema => ({ type: "array", items });
const nullable = (schema: Schema): Schema => ({ anyOf: [schema, { type: "null" }] });
const object = (properties: Record<string, Schema>, required: string[] = Object.keys(properties)): Schema =>
  ({ type: "object", properties, required });

const str: Schema = { type: "string" };
const uuid: Schema = { type: "string", format: "uuid" };
const dateTime: Schema = { type: "string", format: "date-time" };
const date: Schema = { type: "string", format: "date" };
const bool: Schema = { type: "boolean" };
const minor: Schema = { type: "integer", description: "Amount in kobo (1 NGN = 100 kobo). All money is integer minor units." };
const int: Schema = { type: "integer" };

const json = (schema: Schema, description = "OK") => ({ description, content: { "application/json": { schema } } });
const body = (schema: Schema, required = true) => ({ required, content: { "application/json": { schema } } });
const noContent = (description: string) => ({ description });
const error = (description: string) => json(ref("Error"), description);

const idParam = (description: string) => ({ name: "id", in: "path", required: true, description, schema: uuid });

/** Standard error responses for a cookie-authenticated customer route. */
function customerErrors(mutating: boolean) {
  return {
    400: error("The body or query failed validation. `error` holds the first validation message."),
    401: error("No valid session cookie."),
    403: error(mutating
      ? "The Origin header is not the PaySplit web app, or KYC/onboarding is incomplete for this action."
      : "The account is not allowed to perform this action."),
    ...(mutating ? { 415: error("The request body was not application/json.") } : {}),
  };
}

const adminErrors = {
  401: error("No valid session cookie."),
  403: error("The signed-in account is not the configured sandbox admin (`code: ADMIN_REQUIRED`), or the Origin header is wrong."),
  404: error("User not found."),
};

type Operation = {
  tags: string[];
  summary: string;
  description?: string;
  security?: Record<string, string[]>[];
  parameters?: Schema[];
  requestBody?: Schema;
  responses: Record<string, unknown>;
};

const customer = [{ sessionCookie: [] }];

function op(method: "get" | "post" | "put" | "delete", operation: Operation, tag: string): Record<string, Operation> {
  const mutating = method !== "get";
  const errors = operation.security === undefined ? customerErrors(mutating) : {};
  return {
    [method]: {
      security: customer,
      ...operation,
      tags: operation.tags.length ? operation.tags : [tag],
      // Integer-like keys serialize in numeric order, so defaults first lets an operation override them.
      responses: {
        429: error("Rate limit exceeded for this route group."),
        500: error("Unexpected server error."),
        503: error("Database or provider temporarily unavailable; safe to retry with the same details."),
        ...errors, ...operation.responses,
      },
    },
  };
}

const components = {
  securitySchemes: {
    sessionCookie: {
      type: "apiKey",
      in: "cookie",
      name: "paysplit-session",
      description: "HTTP-only Supabase Auth session cookie set by `POST /auth/sign-in` or `POST /auth/verify-email`. " +
        "Large sessions are split into `paysplit-session.0`, `paysplit-session.1`, … chunks. " +
        "The web app calls the API through its own `/api/*` rewrite so the cookie is first-party.",
    },
    paydayCron: {
      type: "http",
      scheme: "bearer",
      description: "`PAYDAY_CRON_SECRET`. When the variable is unset the endpoint answers 404.",
    },
    monnifyWebhookToken: {
      type: "apiKey",
      in: "header",
      name: "monnify-signature",
      description: "Monnify's HMAC-SHA512 signature of the raw body. The path also carries `MONNIFY_TEST_WEBHOOK_TOKEN`.",
    },
  },
  schemas: {
    Error: object({ error: str, code: { type: "string", description: "Machine-readable code where the client needs to branch." } }, ["error"]),
    Account: object({ id: uuid, email: { type: "string", format: "email" }, firstName: str, lastName: str }),
    ProfileBasics: input(profileInputSchema),
    ProfileOverview: object({ account: ref("Account"), profile: nullable(ref("ProfileBasics")) }),
    ExpectedPayday: object({
      dayOfMonth: { type: "integer", minimum: 1, maximum: 31 },
      nextDate: date,
      currentMonthPaydayReached: bool,
      currentMonthSalaryReceived: { type: "boolean", description: "True once a confirmed salary arrived this month (Africa/Lagos)." },
    }, ["dayOfMonth", "nextDate", "currentMonthPaydayReached"]),
    SalaryPreferences: object({ expectedPayday: nullable(ref("ExpectedPayday")) }),
    SalaryIncome: input(salaryIncomeSchema),
    Wallet: {
      allOf: [input(walletSettingsSchema), object({ id: uuid, createdAt: dateTime, sandboxBalanceMinor: minor }, ["id", "createdAt"])],
    },
    Bank: object({ code: str, name: str }),
    BankLookupResult: object({
      bankName: str, accountName: str,
      confirmation: { type: "string", description: "Signed, short-lived token proving the lookup. Send it back when saving the beneficiary." },
    }),
    Beneficiary: object({
      id: uuid, name: str,
      category: { type: "string", enum: ["Family", "Personal", "Rent", "Utilities", "Education", "Bills", "Other"] },
      bankCode: str, bankName: str, accountLastFour: str, accountName: str, narration: nullable(str), createdAt: dateTime,
    }),
    SplitRuleSettings: input(walletSplitSettingsSchema),
    SplitRule: {
      allOf: [
        ref("SplitRuleSettings"),
        object({
          status: { type: "string", enum: ["draft", "active", "paused"] },
          createdAt: dateTime,
          walletId: { ...uuid, description: "Present on wallet rules." },
          beneficiaryId: { ...uuid, description: "Present on beneficiary rules." },
        }, ["status", "createdAt"]),
      ],
    },
    SplitDestination: object({ kind: { type: "string", enum: ["wallet", "beneficiary"] }, id: uuid }),
    SplitPreviewAllocation: object({
      destination: ref("SplitDestination"), destinationName: str, ruleName: str, priority: int,
      requestedMinor: minor, allocatedMinor: minor, availableBeforeMinor: minor,
      outcome: { type: "string", enum: ["planned", "insufficient_funds", "below_one_kobo"] },
    }),
    SplitPreview: object({
      amountMinor: minor, allocatedMinor: minor, remainingMinor: minor, allocations: arrayOf(ref("SplitPreviewAllocation")),
    }),
    SplitRulesOverview: object({
      rules: arrayOf(ref("SplitRule")),
      wallets: arrayOf(object({ id: uuid, name: str, category: str })),
      beneficiaryRules: arrayOf(ref("SplitRule")),
      beneficiaries: arrayOf(object({ id: uuid, name: str, category: str, accountLastFour: str })),
    }),
    WalletRuleContext: object({ wallet: ref("Wallet"), rule: nullable(ref("SplitRule")) }),
    BeneficiaryRuleContext: object({ beneficiary: ref("Beneficiary"), rule: nullable(ref("SplitRule")) }),
    IdentityVerificationProgress: object({
      stage: { type: "string", enum: ["not_started", "in_progress", "complete"] }, mode: { const: "sandbox" },
    }),
    NigeriaSandboxProgress: object({
      provider: { type: "string", enum: ["prembly", "dojah"] }, available: bool,
      stage: { type: "string", enum: ["identity", "liveness", "complete"] },
    }),
    NigeriaSandboxStepResult: object({
      mode: { const: "sandbox" }, method: { type: "string", enum: ["bvn", "nin", "liveness"] },
      outcome: { const: "sample_received" }, stage: { type: "string", enum: ["identity", "liveness", "complete"] },
    }),
    InternationalVerification: object({
      mode: { const: "sandbox" }, available: bool,
      status: { type: "string", enum: ["not_started", "pending", "in_review", "approved", "rejected", "expired"] },
      url: nullable({ type: "string", format: "uri", description: "Didit hosted verification URL." }),
    }),
    TransferStatus: { type: "string", enum: [...transferStatuses] },
    SandboxAccount: object({ reference: str, bankName: str, accountLastFour: str }),
    SandboxMovement: object({
      id: uuid,
      kind: { type: "string", enum: ["simulated_deposit", "simulated_disbursement", "simulated_wallet_allocation"] },
      amountMinor: minor, beneficiaryName: nullable(str), walletName: nullable(str), createdAt: dateTime,
      source: nullable({ type: "string", enum: ["monnify", "admin_test"] }), status: ref("TransferStatus"),
    }, ["id", "kind", "amountMinor", "beneficiaryName", "createdAt"]),
    SandboxLedger: object({ account: ref("SandboxAccount"), balanceMinor: minor, activity: arrayOf(ref("SandboxMovement")) }),
    SandboxOverview: object({ isAdmin: bool, ledger: nullable(ref("SandboxLedger")) }),
    SandboxSplitReview: {
      allOf: [ref("SplitPreview"), object({
        depositId: uuid, depositAt: dateTime, availableMinor: minor,
        basis: { type: "string", enum: ["deposit", "balance"], description: "`balance` when every deposit was already split and the salary account balance is split instead." },
        reviewToken: { type: "string", pattern: "^[a-f0-9]{64}$", description: "Binds the confirmation to exactly this preview." },
      })],
    },
    SandboxSplitResult: {
      allOf: [ref("SplitPreview"), object({
        depositId: uuid, depositAt: dateTime, availableMinor: minor, executedAt: dateTime,
        basis: { type: "string", enum: ["deposit", "balance"], description: "`balance` when every deposit was already split and the salary account balance is split instead." },
                trigger: { type: "string", enum: ["manual", "automatic"] },
        movementIds: { type: "object", additionalProperties: uuid, description: "Keyed by `wallet:<id>` / `beneficiary:<id>`." },
      }, ["depositId", "depositAt", "availableMinor", "executedAt"])],
    },
    SplitOutcome: object({
      status: { type: "string", enum: ["pending", "successful", "partially_completed", "failed"] },
      deliveredMinor: minor,
      transferStatuses: { type: "object", additionalProperties: { type: "string" } },
    }),
    HistoryCursor: object({ beforeAt: dateTime, beforeKind: { type: "string", enum: ["deposit", "wallet", "beneficiary", "split"] }, beforeId: uuid }),
    HistoryEntry: object({
      id: uuid, kind: { type: "string", enum: ["deposit", "wallet", "beneficiary", "split"] }, createdAt: dateTime,
      destinationName: str, amountMinor: minor,
      split: nullable({ allOf: [ref("SandboxSplitResult"), object({ outcome: ref("SplitOutcome") }, [])] }),
      status: str, providerReference: nullable(str),
      source: nullable({ type: "string", enum: ["monnify", "admin_test"] }),
      trigger: nullable({ type: "string", enum: ["manual", "automatic"] }),
    }, ["id", "kind", "createdAt", "destinationName", "amountMinor", "split"]),
    HistoryPage: object({ entries: arrayOf(ref("HistoryEntry")), nextCursor: nullable(ref("HistoryCursor")) }),
    CashFlow: object({ month: { type: "string", example: "2026-12" }, depositedMinor: minor, walletMinor: minor, beneficiaryMinor: minor }),
    SandboxInsights: object({
      isAdmin: bool,
      summary: nullable(object({
        depositedMinor: minor, walletMinor: minor, beneficiaryMinor: minor, salaryBalanceMinor: minor,
        pendingPayoutMinor: minor, splitAllocatedMinor: minor, months: arrayOf(ref("CashFlow")),
        recentActivity: arrayOf(ref("HistoryEntry")),
      }, ["depositedMinor", "walletMinor", "beneficiaryMinor", "salaryBalanceMinor", "splitAllocatedMinor", "months", "recentActivity"])),
    }),
    BeneficiaryTransfer: object({
      id: uuid, beneficiaryId: uuid, beneficiaryName: str, bankName: str, accountLastFour: str, amountMinor: minor,
      status: ref("TransferStatus"), attempts: int, provider: { type: "string", example: "monnify" },
      providerReference: nullable({ type: "string", example: "PS_<transfer>_A1" }), providerStatus: nullable(str),
      lastError: nullable(str), createdAt: dateTime, updatedAt: dateTime, settledAt: nullable(dateTime),
      canRetry: bool, canReturn: bool,
    }),
    BeneficiaryTransferDetail: {
      allOf: [ref("BeneficiaryTransfer"), object({
        history: arrayOf(object({
          attempt: int, reference: str, status: { type: "string", enum: ["sent", "uncertain", "successful", "failed"] },
          providerStatus: nullable(str), detail: nullable(str), createdAt: dateTime, updatedAt: dateTime,
        })),
      })],
    },
    NotificationPreferences: input(notificationPreferencesSchema),
    AdminAccount: { allOf: [ref("Account"), object({ createdAt: dateTime, phone: str })] },
    AdminUser: object({
      account: ref("Account"), joinedAt: dateTime, emailVerified: bool, country: nullable(str),
      verification: { type: "string", enum: ["not_started", "in_progress", "complete", "unavailable"] },
      salaryAccount: nullable(ref("SandboxAccount")), payday: nullable(int), monthlySalaryMinor: nullable(minor),
      totalReceivedMinor: minor,
    }),
    AdminSalaryReceipt: object({
      reference: str, source: { type: "string", enum: ["monnify", "simulated"] }, userId: nullable(uuid),
      amountMinor: minor, verifiedAt: dateTime,
    }),
    AdminOverview: object({ users: arrayOf(ref("AdminUser")), confirmedSalaryMinor: minor, receipts: arrayOf(ref("AdminSalaryReceipt")) }),
    AdminUserDetails: object({
      user: ref("AdminUser"), phoneLastFour: nullable(str), wallets: arrayOf(ref("Wallet")),
      beneficiaries: arrayOf(ref("Beneficiary")), rules: arrayOf(ref("SplitRule")),
      receipts: arrayOf(ref("AdminSalaryReceipt")), sandbox: nullable(ref("SandboxLedger")),
    }),
    AdminPayIn: object({
      depositId: uuid, userId: uuid, adminId: uuid, amountMinor: minor, providerReference: str,
      status: { type: "string", enum: ["confirmed", "split", "no_split", "failed"] },
      result: nullable(ref("SandboxSplitResult")),
      transferStatuses: { type: "object", additionalProperties: ref("TransferStatus") },
      detail: nullable(str), createdAt: dateTime,
    }),
    AdminPayInResult: {
      allOf: [ref("SandboxLedger"), object({
        payIn: object({
          depositId: uuid, providerReference: str, amountMinor: minor,
          status: { type: "string", enum: ["confirmed", "split", "no_split", "failed"] }, adminId: uuid, createdAt: dateTime,
          split: object({
            status: { type: "string", enum: ["split", "no_active_rules", "no_fundable_rules", "cycle_already_split", "failed"] },
            result: nullable(ref("SandboxSplitResult")), detail: nullable(str),
            transferStatuses: { type: "object", additionalProperties: ref("TransferStatus") },
          }, ["status", "result", "detail"]),
        }),
      })],
    },
    PaydayRunResult: object({
      userId: uuid, email: str, period: nullable({ type: "string", example: "2026-12" }),
      expectedOn: nullable(date), nextExpectedOn: nullable(date),
      status: { type: "string", enum: ["received", "awaited", "not_due", "skipped", "failed"] },
      reason: nullable({ type: "string", enum: ["no_sandbox_account", "no_payday", "kyc_incomplete", "error"] }),
      receivedMinor: minor,
    }),
    PaydayRunSummary: object({
      ranAt: dateTime, received: int, awaited: int, notDue: int, skipped: int, failed: int, transfersChecked: int,
      results: arrayOf(ref("PaydayRunResult")),
    }),
    AuditEntry: object({
      id: int, actorId: nullable(uuid), userId: nullable(uuid), action: { type: "string", example: "payout.retry" },
      targetId: nullable(str), detail: { type: "object" }, createdAt: dateTime,
    }),
    LedgerIntegrity: object({
      unbalancedTransactions: { type: "array", items: { type: "object" }, description: "Should always be empty." },
      totalDebitsMinor: minor, totalCreditsMinor: minor,
      balances: { type: "object", additionalProperties: minor, description: "Balance per ledger account (`salary`, `wallet:<id>`, `payout_clearing`, …)." },
    }),
  },
};

const paths: Record<string, Record<string, Operation>> = {
  "/health": op("get", {
    tags: ["Health"], summary: "Liveness check", security: [],
    responses: { 200: json(object({ status: { const: "ok" } })) },
  }, "Health"),

  // Auth
  "/auth/sign-up": op("post", {
    tags: [], summary: "Create an account", security: [],
    description: "Creates a Supabase Auth user and emails a six-digit confirmation code. Rate limited to 20/min per IP.",
    requestBody: body(input(registrationSchema)),
    responses: { 202: noContent("Account created; confirmation code sent."), 400: error("Validation failed."), 403: error("Origin is not the web app.") },
  }, "Auth"),
  "/auth/verify-email": op("post", {
    tags: [], summary: "Confirm the email with the six-digit code and start a session", security: [],
    requestBody: body(input(verificationSchema)),
    responses: { 200: json(ref("Account"), "Verified; session cookies set."), 400: error("Invalid or expired code.") },
  }, "Auth"),
  "/auth/resend-code": op("post", {
    tags: [], summary: "Resend the email confirmation code", security: [],
    requestBody: body(input(emailSchema)), responses: { 202: noContent("Code re-sent if the account exists.") },
  }, "Auth"),
  "/auth/sign-in": op("post", {
    tags: [], summary: "Sign in with email and password", security: [],
    description: "`remember: true` keeps the session for 30 days; otherwise the cookie is session-scoped.",
    requestBody: body(input(loginSchema)),
    responses: { 200: json(ref("Account"), "Signed in; session cookies set."), 400: error("Wrong credentials or unconfirmed email.") },
  }, "Auth"),
  "/auth/forgot-password": op("post", {
    tags: [], summary: "Email a password reset code", security: [],
    requestBody: body(input(emailSchema)), responses: { 202: noContent("Reset code sent if the account exists.") },
  }, "Auth"),
  "/auth/reset-password": op("post", {
    tags: [], summary: "Set a new password with the reset code", security: [],
    requestBody: body(input(passwordResetSchema)), responses: { 204: noContent("Password changed.") },
  }, "Auth"),
  "/auth/session": op("get", {
    tags: [], summary: "Current signed-in account", responses: { 200: json(ref("Account")) },
  }, "Auth"),
  "/auth/sign-out": op("post", {
    tags: [], summary: "Sign out and clear the session cookies", security: [],
    responses: { 204: noContent("Signed out.") },
  }, "Auth"),

  // Profile and salary
  "/profile": {
    ...op("get", { tags: [], summary: "Account and profile basics", responses: { 200: json(ref("ProfileOverview")) } }, "Profile"),
    ...op("put", {
      tags: [], summary: "Save country of residence and phone number",
      description: "The country decides the KYC route: Nigeria uses BVN/NIN + liveness (Prembly or Dojah), other countries use Didit.",
      requestBody: body(ref("ProfileBasics")), responses: { 200: json(ref("ProfileBasics")) },
    }, "Profile"),
  },
  "/salary-preferences": {
    ...op("get", { tags: [], summary: "Expected payday", responses: { 200: json(ref("SalaryPreferences")) } }, "Salary"),
    ...op("put", {
      tags: [], summary: "Set the expected payday (day of month)",
      description: "An estimate used for reminders and the payday check. It never moves money: only a confirmed salary pay-in does.",
      requestBody: body(input(salaryPreferencesInputSchema)), responses: { 200: json(ref("SalaryPreferences")) },
    }, "Salary"),
  },
  "/salary-preferences/income": {
    ...op("get", { tags: [], summary: "Employer and monthly salary", responses: { 200: json(ref("SalaryIncome")) } }, "Salary"),
    ...op("put", {
      tags: [], summary: "Save employer and monthly salary",
      requestBody: body(ref("SalaryIncome")), responses: { 200: json(ref("SalaryIncome")) },
    }, "Salary"),
  },

  // Identity verification
  "/identity-verification/status": op("get", {
    tags: [], summary: "Overall KYC stage", responses: { 200: json(ref("IdentityVerificationProgress")) },
  }, "Identity verification"),
  "/identity-verification/sandbox": {
    ...op("get", {
      tags: [], summary: "Nigerian KYC progress (BVN/NIN then liveness)",
      description: "Only for profiles whose country is NG. The provider is chosen by `NIGERIA_IDENTITY_PROVIDER`.",
      responses: { 200: json(ref("NigeriaSandboxProgress")) },
    }, "Identity verification"),
    ...op("post", {
      tags: [], summary: "Submit a BVN, NIN or liveness check to the provider sandbox",
      description: "Calls Prembly or Dojah in sandbox mode with the provider's documented test numbers.",
      requestBody: body(input(sandboxCheckSchema)), responses: { 200: json(ref("NigeriaSandboxStepResult")) },
    }, "Identity verification"),
  },
  "/identity-verification/international": {
    ...op("get", {
      tags: [], summary: "International KYC status (Didit)",
      description: "Reads the Didit session decision server-side.", responses: { 200: json(ref("InternationalVerification")) },
    }, "Identity verification"),
    ...op("post", {
      tags: [], summary: "Start or resume a Didit hosted verification session",
      responses: { 200: json(ref("InternationalVerification")) },
    }, "Identity verification"),
  },

  // Wallets
  "/wallets": {
    ...op("get", { tags: [], summary: "List savings wallets", responses: { 200: json(arrayOf(ref("Wallet"))) } }, "Wallets"),
    ...op("post", {
      tags: [], summary: "Create a wallet",
      description: "The client generates the wallet `id`, which makes the call idempotent: repeating it returns 200 with the existing wallet.",
      requestBody: body(input(createWalletSchema)),
      responses: { 201: json(ref("Wallet"), "Created."), 200: json(ref("Wallet"), "Already existed (idempotent replay).") },
    }, "Wallets"),
  },
  "/wallets/{id}": {
    ...op("get", {
      tags: [], summary: "Get a wallet", parameters: [idParam("Wallet id")],
      responses: { 200: json(ref("Wallet")), 404: error("Wallet not found.") },
    }, "Wallets"),
    ...op("put", {
      tags: [], summary: "Update a wallet", parameters: [idParam("Wallet id")],
      requestBody: body(input(walletSettingsSchema)), responses: { 200: json(ref("Wallet")), 404: error("Wallet not found.") },
    }, "Wallets"),
  },

  // Beneficiaries
  "/beneficiaries": {
    ...op("get", { tags: [], summary: "List beneficiaries", responses: { 200: json(arrayOf(ref("Beneficiary"))) } }, "Beneficiaries"),
    ...op("post", {
      tags: [], summary: "Save a beneficiary",
      description: "`bankAccount.confirmation` must be the token returned by `POST /beneficiaries/bank-lookup` for the same bank and account.",
      requestBody: body(input(createBeneficiarySchema)), responses: { 201: json(ref("Beneficiary"), "Created.") },
    }, "Beneficiaries"),
  },
  "/beneficiaries/banks": op("get", {
    tags: [], summary: "Nigerian banks supported by the lookup provider", responses: { 200: json(arrayOf(ref("Bank"))) },
  }, "Beneficiaries"),
  "/beneficiaries/bank-lookup": op("post", {
    tags: [], summary: "Resolve an account name (Monnify sandbox name enquiry, or Kora)",
    description: "Any Nigerian bank and 10-digit account number; Monnify's sandbox returns the account name.",
    requestBody: body(input(bankLookupSchema)), responses: { 200: json(ref("BankLookupResult")) },
  }, "Beneficiaries"),
  "/beneficiaries/{id}": {
    ...op("get", {
      tags: [], summary: "Get a beneficiary", parameters: [idParam("Beneficiary id")],
      responses: { 200: json(ref("Beneficiary")), 404: error("Beneficiary not found.") },
    }, "Beneficiaries"),
    ...op("put", {
      tags: [], summary: "Update a beneficiary", parameters: [idParam("Beneficiary id")],
      description: "Changing bank details needs a fresh lookup confirmation.",
      requestBody: body(input(updateBeneficiarySchema)), responses: { 200: json(ref("Beneficiary")) },
    }, "Beneficiaries"),
    ...op("delete", {
      tags: [], summary: "Archive a beneficiary", parameters: [idParam("Beneficiary id")],
      description: "Soft delete: history, transfers and receipts keep referring to it.",
      responses: { 204: noContent("Archived.") },
    }, "Beneficiaries"),
  },

  // Split rules
  "/split-rules": op("get", {
    tags: [], summary: "All rules with their wallets and beneficiaries", responses: { 200: json(ref("SplitRulesOverview")) },
  }, "Split rules"),
  "/split-rules/preview": op("post", {
    tags: [], summary: "What-if split of a sample amount over the active rules",
    description: "Rules run in priority order (1 first, then creation time). Percentages use integer basis points and round down to the kobo; " +
      "a rule that does not fit the remaining amount is skipped (`insufficient_funds`) and the remainder stays in the salary account.",
    requestBody: body(input(splitPreviewInputSchema)), responses: { 200: json(ref("SplitPreview")) },
  }, "Split rules"),
  ...Object.fromEntries((["wallets", "beneficiaries"] as const).map((kind) => {
    const label = kind === "wallets" ? "wallet" : "beneficiary";
    const context = kind === "wallets" ? "WalletRuleContext" : "BeneficiaryRuleContext";
    const params = [idParam(`${label[0]!.toUpperCase()}${label.slice(1)} id`)];
    return [
      [`/split-rules/${kind}/{id}`, {
        ...op("get", { tags: [], summary: `Get the ${label}'s rule`, parameters: params, responses: { 200: json(ref(context)) } }, "Split rules"),
        ...op("post", {
          tags: [], summary: `Create a draft rule for a ${label}`, parameters: params,
          description: "New rules start as `draft`. Idempotent: if a rule exists it is returned with 200.",
          requestBody: body(ref("SplitRuleSettings")),
          responses: { 201: json(ref("SplitRule"), "Created."), 200: json(ref("SplitRule"), "Already existed.") },
        }, "Split rules"),
        ...op("put", {
          tags: [], summary: `Edit the ${label}'s rule`, parameters: params,
          requestBody: body(ref("SplitRuleSettings")), responses: { 200: json(ref("SplitRule")) },
        }, "Split rules"),
        ...op("delete", {
          tags: [], summary: `Delete the ${label}'s rule`, parameters: params, responses: { 204: noContent("Deleted.") },
        }, "Split rules"),
      }],
      [`/split-rules/${kind}/{id}/status`, op("put", {
        tags: [], summary: `Activate or pause the ${label}'s rule`, parameters: params,
        description: "Activation requires completed KYC. Only an active rule can be paused.",
        requestBody: body(input(splitRuleStatusSchema)),
        responses: { 200: json(ref("SplitRule")), 404: error("Rule not found."), 409: error("KYC incomplete (`SPLIT_KYC_REQUIRED`) or invalid status change.") },
      }, "Split rules")],
    ];
  }).flat()),

  // Money
  "/monnify-sandbox": op("get", {
    tags: [], summary: "Salary collection account and balance",
    description: "`ledger` is null until the customer has a reserved collection account.",
    responses: { 200: json(ref("SandboxOverview")) },
  }, "Money"),
  "/monnify-sandbox/activity": op("get", {
    tags: [], summary: "Transaction history (filterable, cursor paginated)",
    parameters: [
      { name: "kind", in: "query", schema: { type: "string", enum: ["deposit", "wallet", "beneficiary", "split"] } },
      { name: "walletId", in: "query", schema: uuid },
      { name: "query", in: "query", schema: { type: "string", maxLength: 120 }, description: "Free-text search on destination names." },
      { name: "status", in: "query", schema: { type: "string", enum: [...transferStatuses, "partially_completed"] } },
      { name: "from", in: "query", schema: date }, { name: "to", in: "query", schema: date },
      { name: "beforeAt", in: "query", schema: dateTime, description: "Cursor: pass all three `before*` values from `nextCursor`." },
      { name: "beforeKind", in: "query", schema: { type: "string", enum: ["deposit", "wallet", "beneficiary", "split"] } },
      { name: "beforeId", in: "query", schema: uuid },
    ],
    responses: { 200: json(ref("HistoryPage")) },
  }, "Money"),
  "/monnify-sandbox/insights": op("get", {
    tags: [], summary: "Dashboard totals and monthly cash flow",
    description: "Counts a beneficiary transfer as sent only once the provider settled it; in-flight money is `pendingPayoutMinor`.",
    responses: { 200: json(ref("SandboxInsights")) },
  }, "Money"),
  "/monnify-sandbox/splits/review": op("get", {
    tags: [], summary: "Preview a Run Now split: the oldest unsplit salary deposit, otherwise the salary account balance",
    responses: { 200: json(ref("SandboxSplitReview")), 409: error("KYC incomplete (`SPLIT_KYC_REQUIRED`) or the salary balance is empty (`PS013`).") },
  }, "Money"),
  "/monnify-sandbox/splits": op("post", {
    tags: [], summary: "Run Now: execute the reviewed split",
    description: "Needs the `reviewToken` from the review, so the user confirms exactly what they saw; repeating the same confirmation returns the first result instead of splitting twice. " +
      "Wallet allocations post ledger legs atomically; beneficiary allocations open transfers on the configured payout rail (Monnify, or simulated for demos). 30/min rate limit.",
    requestBody: body(input(sandboxSplitConfirmationSchema)),
    responses: { 200: json(ref("SandboxSplitResult")), 409: error("KYC incomplete, the preview is stale, or the deposit was already split.") },
  }, "Money"),
  "/monnify-sandbox/disbursements": op("post", {
    tags: [], summary: "One-off payout from the salary account to a saved beneficiary",
    description: "Client-generated `id` makes it idempotent. The database rejects a debit above the balance. 30/min rate limit.",
    requestBody: body(input(sandboxDisbursementSchema)),
    responses: { 200: json(ref("SandboxLedger")), 409: error("Insufficient balance or duplicate id with different details.") },
  }, "Money"),
  "/monnify-sandbox/transfers": op("get", {
    tags: [], summary: "Beneficiary transfers", responses: { 200: json(arrayOf(ref("BeneficiaryTransfer"))) },
  }, "Transfers"),
  "/monnify-sandbox/transfers/{id}": op("get", {
    tags: [], summary: "Transfer detail with every provider attempt",
    description: "Re-checks an open transfer with its payout provider before answering.",
    parameters: [idParam("Transfer id")], responses: { 200: json(ref("BeneficiaryTransferDetail")), 404: error("Transfer not found.") },
  }, "Transfers"),
  "/monnify-sandbox/transfers/{id}/retry": op("post", {
    tags: [], summary: "Retry a failed transfer",
    description: "Before using a new reference (`PS_<transfer>_A<n+1>`) the previous attempt is looked up at the provider; " +
      "if it actually succeeded it is settled instead, so a beneficiary is never paid twice.",
    parameters: [idParam("Transfer id")],
    responses: {
      200: json(ref("BeneficiaryTransferDetail")),
      409: error("Not failed (`TRANSFER_NOT_FAILED`), previous attempt unconfirmed (`TRANSFER_UNCONFIRMED`), retry limit reached, or already retrying."),
    },
  }, "Transfers"),
  "/monnify-sandbox/transfers/{id}/return": op("post", {
    tags: [], summary: "Return a failed transfer's money to the salary account",
    description: "Posts a reversal from payout clearing back to `salary`; history is never edited.",
    parameters: [idParam("Transfer id")],
    responses: { 200: json(ref("BeneficiaryTransferDetail")), 409: error("Only a failed transfer can be returned.") },
  }, "Transfers"),
  "/monnify-sandbox/statement": op("get", {
    tags: [], summary: "Download a statement (CSV or PDF)",
    description: "Opening + received + returned − allocations − transfers = closing. 20/min rate limit.",
    parameters: [
      { name: "from", in: "query", required: true, schema: date },
      { name: "to", in: "query", required: true, schema: date },
      { name: "format", in: "query", schema: { type: "string", enum: ["csv", "pdf"], default: "csv" } },
    ],
    responses: {
      200: { description: "Statement file", content: { "text/csv": { schema: str }, "application/pdf": { schema: { type: "string", format: "binary" } } } },
    },
  }, "Statements"),
  "/monnify-sandbox/receipts/{id}": op("get", {
    tags: [], summary: "Download a PDF receipt for a transaction", parameters: [idParam("Movement or transfer id")],
    responses: {
      200: { description: "Receipt", content: { "application/pdf": { schema: { type: "string", format: "binary" } } } },
      404: error("Transaction not found."),
    },
  }, "Statements"),
  "/monnify-sandbox/notifications": {
    ...op("get", { tags: [], summary: "Email preferences", responses: { 200: json(ref("NotificationPreferences")) } }, "Notifications"),
    ...op("put", {
      tags: [], summary: "Update email preferences",
      description: "Failed-transfer alerts are always sent and cannot be turned off.",
      requestBody: body(ref("NotificationPreferences")), responses: { 200: json(ref("NotificationPreferences")) },
    }, "Notifications"),
  },
  "/monnify-sandbox/admin/account": op("post", {
    tags: ["Admin"], summary: "Deprecated: unscoped funding (always 409)",
    description: "Kept so old clients get a clear answer. Use `POST /admin/users/{id}/sandbox/account`.",
    responses: { 409: error("`FUNDING_RECIPIENT_REQUIRED`"), ...adminErrors },
  }, "Admin"),
  "/monnify-sandbox/admin/deposits": op("post", {
    tags: ["Admin"], summary: "Deprecated: unscoped deposit (always 409)",
    description: "Use `POST /admin/users/{id}/sandbox/deposits`.",
    responses: { 409: error("`FUNDING_RECIPIENT_REQUIRED`"), ...adminErrors },
  }, "Admin"),

  // Webhooks and internal
  "/webhooks/monnify/sandbox/{token}": op("post", {
    tags: ["Webhooks"], summary: "Monnify transaction-completion webhook", security: [{ monnifyWebhookToken: [] }],
    description: "The path token must equal `MONNIFY_TEST_WEBHOOK_TOKEN`. The raw body signature is checked, then the payment is " +
      "re-verified with Monnify's transaction lookup before anything is credited. The deposit id is a UUIDv5 of the payment " +
      "reference, so redelivered notifications never credit or split twice. 120/min rate limit.",
    parameters: [{ name: "token", in: "path", required: true, schema: str }],
    requestBody: { required: true, content: { "application/json": { schema: { type: "object", description: "Monnify event payload." } } } },
    responses: {
      200: noContent("Accepted (also for duplicates)."), 400: error("Invalid notification payload."), 401: error("Bad signature."),
      404: error("Unknown token."), 415: error("Not JSON."), 503: error("Monnify has not confirmed the payment yet; Monnify retries."),
    },
  }, "Webhooks"),
  "/internal/payday-runs": op("post", {
    tags: ["Internal"], summary: "Payday check (cron)", security: [{ paydayCron: [] }],
    description: "Called daily by an external scheduler (or hourly in-process with `PAYDAY_AUTORUN=true`). For each customer, reports " +
      "whether this month's confirmed salary was received, is still awaited, or is not yet due, and reconciles open transfers. " +
      "It never moves salary on its own, so running it twice is harmless.",
    responses: {
      200: json(ref("PaydayRunSummary")), 401: error("Missing or wrong bearer token."), 404: error("`PAYDAY_CRON_SECRET` is not set."),
    },
  }, "Internal"),

  // Admin
  "/admin/session": op("get", { tags: ["Admin"], summary: "Admin account", security: customer,
    responses: { 200: json(ref("AdminAccount")), ...adminErrors } }, "Admin"),
  "/admin/settings": op("put", {
    tags: ["Admin"], summary: "Update the admin's name and phone", security: customer,
    requestBody: body(input(adminProfileSchema)), responses: { 200: json(ref("AdminAccount")), ...adminErrors },
  }, "Admin"),
  "/admin/overview": op("get", { tags: ["Admin"], summary: "All customers and confirmed salary receipts", security: customer,
    responses: { 200: json(ref("AdminOverview")), ...adminErrors } }, "Admin"),
  "/admin/users/{id}": op("get", {
    tags: ["Admin"], summary: "One customer's wallets, beneficiaries, rules and ledger", security: customer,
    parameters: [idParam("Customer id")], responses: { 200: json(ref("AdminUserDetails")), ...adminErrors },
  }, "Admin"),
  "/admin/users/{id}/sandbox": op("get", {
    tags: ["Admin"], summary: "Customer's collection account and balance", security: customer,
    parameters: [idParam("Customer id")], responses: { 200: json(nullable(ref("SandboxLedger"))), ...adminErrors },
  }, "Admin"),
  "/admin/users/{id}/sandbox/account": op("post", {
    tags: ["Admin"], summary: "Provision the customer's Monnify reserved (collection) account", security: customer,
    description: "Requires the customer to have completed KYC.",
    parameters: [idParam("Customer id")], responses: { 200: json(ref("SandboxLedger")), ...adminErrors, 409: error("KYC incomplete (`SANDBOX_KYC_REQUIRED`) or account already linked.") },
  }, "Admin"),
  "/admin/users/{id}/sandbox/deposits": op("post", {
    tags: ["Admin"], summary: "Test pay-in: credit a confirmed salary and run the automatic split", security: customer,
    description: "Goes through the same confirmed-salary intake as a Monnify webhook. The client-generated `id` makes it idempotent. " +
      "Each admin Pay Salary is its own pay cycle, so the customer's active rules split it straight away. " +
      "A Monnify employer payment is split automatically once per Lagos calendar month (`cycle_already_split` otherwise).",
    parameters: [idParam("Customer id")], requestBody: body(input(sandboxDepositSchema)),
    responses: { 200: json(ref("AdminPayInResult")), ...adminErrors, 409: error("KYC incomplete (`SANDBOX_KYC_REQUIRED`) or no collection account.") },
  }, "Admin"),
  "/admin/pay-ins": op("get", { tags: ["Admin"], summary: "Recent admin test pay-ins and their split results", security: customer,
    responses: { 200: json(arrayOf(ref("AdminPayIn"))), ...adminErrors } }, "Admin"),
  "/admin/payday-runs": op("post", { tags: ["Admin"], summary: "Run the payday check now", security: customer,
    description: "Same as `POST /internal/payday-runs`, triggered from the admin console and written to the audit log.",
    responses: { 200: json(ref("PaydayRunSummary")), ...adminErrors } }, "Admin"),
  "/admin/audit": op("get", {
    tags: ["Admin"], summary: "Audit log (latest 200)", security: customer,
    parameters: [{ name: "userId", in: "query", schema: uuid, description: "Only entries about this customer." }],
    responses: { 200: json(arrayOf(ref("AuditEntry"))), ...adminErrors },
  }, "Admin"),
  "/admin/users/{id}/ledger": op("get", {
    tags: ["Admin"], summary: "Double-entry self-check for one customer", security: customer,
    parameters: [idParam("Customer id")],
    responses: { 200: json(ref("LedgerIntegrity")), ...adminErrors, 503: error("Could not check the ledger.") },
  }, "Admin"),
};

export const openApiDocument = {
  openapi: "3.1.0",
  info: {
    title: "PaySplit API",
    version: "1.0.0",
    description: [
      "PaySplit routes a confirmed salary into savings wallets and beneficiary transfers using the customer's split rules.",
      "",
      "**Authentication.** Customer routes use the HTTP-only `paysplit-session` cookie from `POST /auth/sign-in`. The web app",
      "reaches the API through its own `/api/*` rewrite, so in production the cookie belongs to the web origin.",
      "",
      "**CSRF protection.** Every non-GET request on cookie routes must carry `Origin` equal to `WEB_ORIGIN`, so state-changing",
      "calls only work from the PaySplit web app. From this page, *Try it out* works for `/health` and `/internal/payday-runs`.",
      "",
      "**Money.** All amounts are integers in kobo (`…Minor`). Errors are `{ \"error\": string, \"code\"?: string }`.",
      "",
      "**Sandbox.** Every provider runs in test mode: Monnify (collections), Monnify Disbursements (payouts; PAYOUT_PROVIDER=simulated for demos), Monnify/Kora (bank lookup),",
      "Prembly/Dojah/Didit (KYC). No real money moves.",
    ].join("\n"),
  },
  servers: [{ url: "/", description: "This API" }],
  tags: [
    { name: "Health" }, { name: "Auth" }, { name: "Profile" }, { name: "Salary" }, { name: "Identity verification" },
    { name: "Wallets" }, { name: "Beneficiaries" }, { name: "Split rules" }, { name: "Money" }, { name: "Transfers" },
    { name: "Statements" }, { name: "Notifications" }, { name: "Webhooks" }, { name: "Internal" },
    { name: "Admin", description: "Sandbox admin console. Only the verified account in `MONNIFY_SANDBOX_ADMIN_EMAIL`." },
  ],
  paths,
  components,
} as const;
