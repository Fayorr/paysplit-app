# PaySplit

PaySplit routes a user's incoming salary into savings wallets and transfers to other people, using split rules the user defines. Each user gets a dedicated collection account; when a confirmed salary lands in it, PaySplit splits it automatically (once per pay cycle) and keeps an auditable, double-entry record of every kobo.

Built for the Talent Nation full-stack assessment. Every provider runs in sandbox or test mode, and no real money moves.

| | |
|---|---|
| **Web app** | https://paysplit-app-sand.vercel.app |
| **Web app (Admin)** | https://paysplit-app-sand.vercel.app/admin  (use fayokunmiosho@gmail.com for both email and password) |
| **API** | https://paysplit-api-72gq.onrender.com (wake up server first with health check at [`/health`](https://paysplit-api-72gq.onrender.com/health)) |
| **API reference (Swagger UI)** | https://paysplit-api-72gq.onrender.com/docs (raw spec at [`/docs/openapi.json`](https://paysplit-api-72gq.onrender.com/docs/openapi.json), and committed as [docs/openapi.yaml](docs/openapi.yaml)) |
| **Tool-choice writeup** | [docs/tool-choices.md](docs/tool-choices.md) |
| **Demo video** | _https://www.loom.com/share/56b2da70818e450a81a08139bb4ccefb_ |

> The API runs on Render's free tier, which sleeps when idle. The first request after a quiet spell can take about 50 seconds while it wakes up.

## Contents

1. [What it does](#what-it-does)
2. [Architecture](#architecture)
3. [Tech and tool choices](#tech-and-tool-choices)
4. [Providers](#providers)
5. [How money moves: ledger, idempotency and safety](#how-money-moves-ledger-idempotency-and-safety)
6. [Security](#security)
7. [API reference](#api-reference)
8. [Running locally](#running-locally)
9. [Environment variables](#environment-variables)
10. [Database migrations](#database-migrations)
11. [Tests](#tests)
12. [Deployment](#deployment)
13. [Demo walkthrough: admin test pay-in](#demo-walkthrough-admin-test-pay-in)
14. [Known limitations](#known-limitations)

## What it does

- **Accounts.** Sign up with an email code, sign in (with an optional 30-day "remember me"), reset the password, and manage profile, salary and email preferences.
- **KYC before money moves.** Nigerian users verify their BVN or NIN and then pass a liveness check (Prembly or Dojah sandbox). Users in other countries use Didit's hosted ID, liveness and face-match flow. Unverified users can set up wallets, beneficiaries and draft rules, but they can't activate rules, receive a collection account or move money.
- **Dedicated collection account.** Each verified user gets a Monnify reserved account. A salary counts only once it's confirmed, either by a verified Monnify webhook or by an admin test pay-in that runs through the same intake code.
- **Wallets, beneficiaries and rules.** Users can create savings wallets, add bank beneficiaries (the account name is resolved through Monnify's sandbox name enquiry), and set up rules by fixed amount or percentage, each with a priority from 1 to 10. Rules move through draft, active and paused, and a preview shows the split before it runs.
- **Automatic and manual splits.** The first confirmed employer salary in a pay cycle (a calendar month in Lagos time) is split automatically across the active rules. Each admin **Pay Salary** counts as its own pay cycle, so it splits straight away. **Run Now** splits any later deposit on demand after the user reviews it.
- **Payouts.** Wallet allocations are ledger moves. Beneficiary allocations become real Flutterwave test-mode transfers, with retry, return-to-salary, and reconciliation of uncertain outcomes.
- **Visibility.** The dashboard shows balances and the next payday. Transactions can be filtered and searched, and each one opens to show its provider reference and every transfer attempt. There are analytics, PDF receipts, and statements in CSV or PDF.
- **Notifications.** Users get in-app status and emails through Resend: salary received, split summary, transfer receipt, and failed-transfer alerts (the last one can't be turned off).
- **Admin console** (`/admin`). One configured sandbox admin can view every customer and their ledger, provision collection accounts, send test pay-ins, run the payday check, and read the audit log.
- **Responsive.** The desktop layouts follow the web Figma, and screens under 650px follow the mobile designs.

## Architecture

```
 Browser ──► Next.js web (Vercel) ──/api/* rewrite──► Express API (Render) ──► Supabase Postgres + Auth
                                                         │
                                                         ├─► Monnify sandbox   (reserved accounts, transaction lookup)
                                                         ├─► Flutterwave test  (beneficiary transfers)
                                                         ├─► Monnify          (bank list, account-name lookup)
                                                         ├─► Prembly / Dojah   (BVN, NIN, liveness, Nigeria)
                                                         ├─► Didit             (international ID + liveness)
                                                         └─► Resend            (transactional email)
 Monnify ──webhook──► /webhooks/monnify/sandbox/:token
 Scheduler ──bearer──► /internal/payday-runs
```

**Monorepo (pnpm workspaces)**

| Path | What lives there |
|---|---|
| `apps/web` | Next.js 16 (App Router, React 19). Pages in `src/app`, feature UI in `src/features`, shared components in `src/components`, API client in `src/lib/api`. |
| `apps/api` | Express 5 + TypeScript. `routes` wire HTTP, `controllers` parse and validate input, `services` and `repositories` hold the business rules, `integrations` wrap each provider, and `middleware` covers sessions, origin checks, rate limits and errors. |
| `packages/contracts` | Zod request schemas and response types shared by web and API. The API validates with the same schemas the forms use, and the OpenAPI spec is generated from them too. |
| `supabase/migrations` | The Postgres schema, row-level security, and the SQL functions that move money atomically. |

**Request path.** The browser only ever talks to the web origin. Next.js rewrites `/api/*` to the API, so the HTTP-only session cookie is first-party and the browser never needs CORS. The API checks the session with Supabase Auth on every protected request. Customer data is read through the user's own Supabase session, so row-level security applies. Money movements run in `security definer` SQL functions that take the user id from the verified session.

**Background work.** The API reconciles open transfers in-process every two minutes. A daily `POST /internal/payday-runs`, called by an external scheduler with a bearer secret (or hourly in-process with `PAYDAY_AUTORUN=true`), reports whose salary arrived, is still awaited or isn't due yet, and also reconciles transfers. Payday never moves money by itself: only a confirmed payment does.

## Tech and tool choices

There's a full writeup with the alternatives I considered in **[docs/tool-choices.md](docs/tool-choices.md)**. The short version:

| Choice | Why |
|---|---|
| **TypeScript** everywhere | One language and one type system across UI, API and contracts, so a change to a request shape fails the build on both sides. |
| **Next.js** on **Vercel** | It matches the Figma page structure, the `/api` rewrite keeps cookies first-party, and Vercel's free tier deploys from `main`. |
| **Express 5** on **Render** | A small, explicit HTTP layer that's easy to audit for a payments API. Express 5 forwards async errors on its own. Render's free tier runs a long-lived Node process, which the reconciliation timer and webhooks need. |
| **Supabase** (Postgres + Auth) | Free hosted Postgres with row-level security, transactions and constraint triggers for the ledger, plus email-code auth without running my own identity service. |
| **Zod 4** | One schema for runtime validation, TypeScript types and JSON Schema (used for OpenAPI). |
| **pnpm workspaces** | Fast, strict installs, and the shared `contracts` package without publishing. |
| **node:test + tsx** | Built-in test runner with no extra framework, running TypeScript directly. |
| **Swagger UI** (`swagger-ui-dist`) | Self-hosted API reference at `/docs`, served from the API with a strict CSP and no CDN. |
| Providers | Covered in the next section. Each one was picked because its sandbox is free and actually works for this flow. |

## Providers

| Need | Provider | Notes |
|---|---|---|
| Collection account + salary confirmation | **Monnify** sandbox | Reserved accounts (`/api/v2/bank-transfer/reserved-accounts`). Each webhook is checked against its HMAC signature and then re-verified with Monnify's transaction lookup before anything is credited. |
| Beneficiary payouts | **Monnify** Disbursements sandbox, **Flutterwave** test mode, or **simulated** | Chosen with `PAYOUT_PROVIDER`. Monnify needs Disbursements enabled, the per-transfer OTP off, and its static-IP whitelist (calls go through `MONNIFY_PROXY_URL`). Flutterwave accepts only `FLWSECK_TEST-` keys. `simulated` marks beneficiaries credited for demos and says so everywhere. |
| Bank list + account-name lookup | **Monnify** sandbox (default) or **Kora** | Same provider that pays beneficiaries, so any verified account is one Monnify can pay. |
| Nigerian KYC (BVN/NIN + liveness) | **Prembly** (default) or **Dojah** sandbox | Chosen with `NIGERIA_IDENTITY_PROVIDER`. Use the provider's test numbers; the UI has a "Use sample number" button. |
| International KYC + liveness | **Didit** test mode | Hosted ID verification, passive liveness and face match. The decision is read on the server after the user returns. |
| Auth | **Supabase Auth** | Six-digit email codes for sign-up and password reset (templates in `supabase/templates`). |
| Email | **Resend** (hosted), **Mailpit** (local) | Queued once per event in `notification_outbox`. |

## How money moves: ledger, idempotency and safety

**Integer kobo only.** Every amount is an integer number of kobo (`…Minor`). Percentages are stored as basis points (1–10,000), and each share is `floor(amount × bps / 10000)` using BigInt, so nothing is ever rounded up or created. Whatever isn't allocated stays in the salary account.

**Split order.** Rules run by priority (1 first), then by creation time. A rule that no longer fits the remaining amount is skipped and marked `insufficient_funds`, and the rules after it still get a chance. The preview, Run Now and the automatic split all share `planAllocations` from `packages/contracts`, so what the user sees is exactly what runs.

**Double-entry ledger.** Every movement posts balanced debit and credit legs to `ledger_entries` inside the same database transaction. A deferred constraint trigger (`ledger_entries_balanced`) rejects any transaction that doesn't sum to zero. The accounts are `external_collections`, `salary`, `wallet:<id>`, `payout_clearing` and `beneficiary_payouts`. Balances, insights and statements are all derived from these legs. Entries are append-only, so a returned transfer posts a reversal instead of editing history. `GET /admin/users/:id/ledger` runs a self-check that lists any unbalanced transactions (there should be none), total debits and credits, and the balance per account.

**Idempotency, layer by layer.**

| Risk | Guard |
|---|---|
| Monnify sends the same webhook twice | The deposit id is a UUIDv5 of the provider payment reference, and the reference has a unique index in the ledger, so a redelivery is a no-op. |
| A double-click on "create" or "fund" | The client generates the UUID for wallets, beneficiaries, pay-ins and disbursements. A repeated wallet or pay-in returns the existing record, and a repeated beneficiary is rejected with 409 instead of creating a second one. |
| The automatic split runs twice in a cycle | A unique index on `(user_id, pay_cycle) where trigger = 'automatic'`. A second employer salary in the same month stays in the salary account until the user chooses Run Now. An admin Pay Salary uses its own cycle (`admin:<deposit id>`), and a deposit can only be split once. |
| Run Now confirms something the user didn't see | The review returns a `reviewToken` bound to that exact preview. The confirmation fails if anything changed in between. |
| A beneficiary gets paid twice | Each attempt has its own reference (`PS_<transfer>_A<n>`). A timeout or unclear answer is recorded as **uncertain** and looked up at Flutterwave by reference before anything is resent. A new reference is only used after the provider confirms the last attempt failed, and if a retry finds the earlier attempt actually succeeded, it settles that one instead. |
| A payday cron fires twice | Payday only reports and reconciles. It never credits or splits, so running it again is harmless. |

**Split status** follows its transfers. It's pending while any transfer is still open, successful when every allocation has landed, partially completed when only some have, and failed when none have. A failed transfer keeps its money in `payout_clearing` until the user retries it or returns it to the salary account. Dashboards and statements count a transfer as sent only after the provider has settled it.

**Statements reconcile:** opening + received + returned − wallet allocations − transfers = closing.

**Audit log.** `audit_log` records pay-ins, splits, payouts, retries, returns, admin views, payday checks and profile and notification changes, with the actor, the subject user and details. Admins can see it at `/admin`.

## Security

- **Sessions.** These are Supabase Auth sessions in HTTP-only, `SameSite=Lax` cookies, marked `Secure` whenever the web origin is HTTPS. Passwords never touch PaySplit's database.
- **CSRF.** Every non-GET request on a cookie route has to carry `Origin` equal to `WEB_ORIGIN`, otherwise it gets a 403.
- **Authorization.** Row-level security covers all customer tables. The money functions are `security definer` and scoped to the session's user id. Admin routes run three checks in order: browser origin, then a verified session, then the email matching `MONNIFY_SANDBOX_ADMIN_EMAIL` with the hosted sandbox explicitly enabled.
- **Validation.** Every body goes through a strict Zod schema (unknown keys are rejected), with per-route body size limits and UUID path parameters.
- **Rate limits.** 20 requests per minute per IP on credential endpoints, 30 per minute on money-moving requests, 20 per minute on downloads, and 120 per minute on the Monnify webhook.
- **Secrets.** All secrets stay on the server in environment variables, and provider adapters refuse live keys. The Monnify webhook path carries a secret token and is also signature-checked. The cron endpoint uses a constant-time bearer comparison and returns 404 when no secret is configured.
- **Personal data.** Account numbers are shown only as the last four digits. The KYC adapters discard the provider's identity payload after the check, and statement CSVs neutralise spreadsheet formulas.

## API reference

The OpenAPI 3.1 spec lives at **`/docs`** (Swagger UI) and **`/docs/openapi.json`**. It covers all 72 operations: auth, profile, salary, KYC, wallets, beneficiaries, split rules, money, transfers, statements, notifications, the Monnify webhook, the `/internal/payday-runs` cron endpoint, and the admin routes.

- Request bodies are generated from the same Zod schemas the controllers use (`apps/api/src/docs/openapi.ts`), so they can't drift.
- A copy is committed as [`docs/openapi.yaml`](docs/openapi.yaml) for import into Postman, Insomnia or any Swagger editor. Regenerate it with `pnpm --filter @paysplit/api openapi:export`, and a test fails if it falls out of date.
- `apps/api/test/openapi.test.ts` reads every `*.routes.ts` file and fails if a route is missing from the spec, or if the spec lists a route the app doesn't serve.
- Because of the origin check, **Try it out** only works for `/health` and `/internal/payday-runs` from the docs page. The customer routes are meant to be called through the web app.

## Running locally

**Requirements:** Node.js 22.13+ (or 24+), pnpm 10, and Docker (for the local Supabase stack).

```sh
pnpm install

# 1. Local Supabase: Postgres, Auth, and the Mailpit inbox at http://localhost:54324
npx supabase@3.5.0 start -x realtime,storage-api,imgproxy,postgres-meta,studio,edge-runtime,logflare,vector,supavisor
npx supabase@3.5.0 status -o env        # copy the publishable and secret keys

# 2. Configure the API (see Environment variables below)
cp apps/api/.env.example apps/api/.env

# 3. Start web (http://localhost:3000) and API (http://127.0.0.1:4000)
pnpm dev
```

Sign up at http://localhost:3000. The confirmation code arrives in Mailpit. To use the admin console locally, set `MONNIFY_SANDBOX_ADMIN_EMAIL` to the email of a verified local account and restart the API. Locally, the sandbox (admin console, rule activation, Run Now) turns on automatically when both `SUPABASE_URL` and `WEB_ORIGIN` are loopback addresses.

**Provider sandboxes.** Each provider needs its own free test account:

- **Monnify.** Add the test API key, secret and contract code. Generate `MONNIFY_TEST_WEBHOOK_TOKEN` with `openssl rand -hex 32` and set Monnify's *Transaction completion* webhook to `https://<api>/webhooks/monnify/sandbox/<token>`. Treat that whole URL as a secret.
- **Flutterwave.** Add the test secret key (`FLWSECK_TEST-…`). The test wallet needs a balance, and each transfer is capped at ₦50,000.
- **Prembly or Dojah.** Copy the sandbox keys and set `NIGERIA_IDENTITY_PROVIDER`.
- **Didit.** In test mode, create a workflow with ID Verification, Passive Liveness and Face Match, then copy the API key and workflow ID. Allow your `WEB_ORIGIN` as a callback domain.
- **Email.** Locally, set `EMAIL_DEV_MAILPIT_URL=http://127.0.0.1:54324`. When hosted, set `RESEND_API_KEY` and `EMAIL_FROM`.

To have the local Supabase Auth send real emails through Gmail instead of Mailpit, put the SMTP settings (`SUPABASE_AUTH_EMAIL_SMTP_*`) in the ignored `supabase/.env` and restart the stack.

## Environment variables

**API (`apps/api/.env`).** `apps/api/.env.example` lists every variable.

| Variable | Required | Purpose |
|---|---|---|
| `PORT`, `HOST` | | Listen address (defaults `4000`, `127.0.0.1`; use `0.0.0.0` on Render). |
| `WEB_ORIGIN` | ✓ | Exact web origin. Used for the CSRF origin check and cookie settings. |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` | ✓ | Supabase project. The secret key is only used server-side for service operations. |
| `PAYSPLIT_HOSTED_SANDBOX` | hosted | Set `true` to enable the sandbox on an HTTPS deployment. |
| `MONNIFY_SANDBOX_ADMIN_EMAIL` | ✓ | The one verified account allowed into `/admin`. |
| `MONNIFY_TEST_API_KEY`, `MONNIFY_TEST_SECRET_KEY`, `MONNIFY_TEST_CONTRACT_CODE` | ✓ | Monnify sandbox. |
| `MONNIFY_TEST_WEBHOOK_TOKEN` | ✓ | Secret path segment for the webhook. |
| `PAYOUT_PROVIDER` | | Payout rail for new transfers: `flutterwave` (default), `monnify` (Monnify Disbursements sandbox) or `simulated` (demo only: every beneficiary is marked credited and no money moves). |
| `MONNIFY_TEST_WALLET_ACCOUNT_NUMBER` | | Monnify disbursement wallet account number, required when `PAYOUT_PROVIDER=monnify`. |
| `MONNIFY_PROXY_URL` | | Static-IP proxy (e.g. Fixie or QuotaGuard Static, `http://user:pass@host:port`) that every Monnify API call goes through, so Monnify can whitelist fixed IPs. Unset: calls go direct. |
| `MONNIFY_SANDBOX_DESTINATION` | | `<bankCode>:<accountNumber>` that Monnify payouts go to instead of the saved beneficiary account. Only needed for older beneficiaries saved on the test-only bank code `001`, which Monnify cannot resolve. |
| `FLUTTERWAVE_TEST_SECRET_KEY` | ✓ | Payouts (test keys only). |
| `FLUTTERWAVE_SANDBOX_DESTINATION` | | `test_account` (default) pays Flutterwave's test account 044/0690000040. `beneficiary` sends to the saved account instead. |
| `FLUTTERWAVE_SANDBOX_OUTCOME` | | `success` appends Flutterwave's mock-success suffix to references. |
| `PAYOUT_RECONCILE` | | `false` turns off the two-minute reconciliation timer. |
| `BANK_LOOKUP_PROVIDER` | | Bank lookup: Monnify (default) or `kora`. |
| `KORA_TEST_SECRET_KEY` | | Kora bank lookup. |
| `BENEFICIARY_LOOKUP_SECRET` | | Signs lookup confirmations. Derived from the Supabase secret if unset. |
| `NIGERIA_IDENTITY_PROVIDER` | | `prembly` (default) or `dojah`. |
| `PREMBLY_TEST_SECRET_KEY`, `DOJAH_SANDBOX_APP_ID`, `DOJAH_SANDBOX_SECRET_KEY` | | Nigerian KYC. |
| `DIDIT_SANDBOX_API_KEY`, `DIDIT_SANDBOX_WORKFLOW_ID` | | International KYC. |
| `PAYDAY_CRON_SECRET` | | Bearer token for `POST /internal/payday-runs`. Leave unset and the endpoint returns 404. |
| `PAYDAY_AUTORUN` | | `true` runs the payday check hourly in-process. |
| `RESEND_API_KEY`, `EMAIL_FROM` | hosted | Transactional email. |
| `EMAIL_DEV_MAILPIT_URL` | local | Send email to local Mailpit instead. |

**Web (`apps/web/.env`)**

| Variable | Purpose |
|---|---|
| `PAYSPLIT_API_ORIGIN` | Where `/api/*` is rewritten to (default `http://127.0.0.1:4000`; on Vercel, the Render URL). |

## Database migrations

The schema lives in `supabase/migrations`, in timestamp order. The main steps:

| Migration | Adds |
|---|---|
| `…_create_customer_profiles` → `…_support_beneficiary_split_rules` | Profiles, wallets, split rules, salary preferences, beneficiaries, all with row-level security |
| `…_create_monnify_sandbox_collections`, `…_create_monnify_sandbox_ledger` | Verified Monnify receipts and the collection-account ledger |
| `…_international_verification_sessions`, `…_nigeria_sandbox_verification_progress` | KYC progress |
| `…_split_rule_lifecycle`, `…_run_sandbox_salary_splits` | Draft/active/paused rules and the atomic split function |
| `…_confirmed_salary_intake` | A single intake for confirmed salary, and the unique provider reference |
| `…_double_entry_ledger_and_payouts` | `ledger_entries`, the balance trigger, transfers and attempts, and `ledger_integrity()` |
| `…_audit_log_and_notifications` | `audit_log`, `notification_outbox`, preferences |
| `…_one_split_per_pay_cycle` | Unique automatic split per Lagos month, and split status derived from transfers |

```sh
npx supabase@3.5.0 migration up          # apply pending migrations to the running local stack
npx supabase@3.5.0 db reset              # rebuild local from scratch (wipes local data)
npx supabase@3.5.0 db push               # apply to the linked hosted project (after `supabase link`)
```

## Tests

```sh
pnpm typecheck                     # contracts, API and web
pnpm build
pnpm --filter @paysplit/api test   # node:test suite (apps/api/test)
```

The suite covers the allocation planner (ordering, rounding, insufficient funds), payday dates in Lagos time (including month ends and midnight edges), cron token checks, the idempotent deposit id and transfer references, mapping provider statuses to final outcomes, signed bank-lookup confirmations, each provider adapter refusing live or missing keys, Monnify webhook verification, the hosted-sandbox gate, statement CSV and PDF output (including formula injection), the rate limiter, and the OpenAPI route coverage check.

## Deployment

| Piece | Host | Setup |
|---|---|---|
| Web | **Vercel** (free) | Root `apps/web`. Build command from `apps/web/vercel.json` (`pnpm --filter @paysplit/contracts build && pnpm build`). Set `PAYSPLIT_API_ORIGIN` to the Render URL. Deploys on push to `main`. |
| API | **Render** web service (free) | Build, for example: `pnpm install && pnpm --filter @paysplit/contracts build && pnpm --filter @paysplit/api build`. Start: `pnpm --filter @paysplit/api start`. Set `HOST=0.0.0.0`, `PAYSPLIT_HOSTED_SANDBOX=true`, HTTPS `WEB_ORIGIN` and `SUPABASE_URL`, plus the provider test keys. |
| Database + Auth | **Supabase** (free) | Push the migrations. In Auth settings, turn on email confirmation, add the code templates from `supabase/templates`, and set custom SMTP if needed. |
| Webhook | Monnify dashboard | Transaction completion → `https://paysplit-api-72gq.onrender.com/webhooks/monnify/sandbox/<token>` |
| Payday cron | Any free scheduler (e.g. cron-job.org or a GitHub Actions schedule) | Daily `POST https://paysplit-api-72gq.onrender.com/internal/payday-runs` with `Authorization: Bearer $PAYDAY_CRON_SECRET`. This also wakes the free Render instance. |

## Demo walkthrough: admin test pay-in

Monnify's sandbox can't send a real salary into a reserved account on a schedule, so the admin console sends a **test pay-in**. It goes through exactly the same confirmed-salary code path as a verified Monnify webhook (`creditConfirmedSalary`).

1. **As a customer** on the web app, sign up and confirm the email code, then complete **Profile Basics**.
2. Complete **KYC**. For Nigeria, choose BVN or NIN, press **Use sample number**, then finish liveness. For other countries, go through Didit's test flow.
3. Set the **monthly salary and payday**, then create a **wallet** (e.g. Savings) and a **beneficiary** (any real Nigerian bank and account number; Monnify's sandbox looks up the name and no money moves).
4. Create split rules, e.g. 10% to Savings and ₦20,000 to the beneficiary, then **activate** them. Use **Preview** to check the numbers first.
5. **As the admin**, go to `/admin/login` and sign in with the configured admin account. Open **Manage Users** and pick the customer.
6. Click **Set up sandbox account** to provision the Monnify reserved account, then **Fund sandbox** with an amount such as ₦300,000.
7. The pay-in is credited as confirmed salary and split automatically right away. **Test Pay-ins and Splits** on `/admin` shows the result and each transfer's status. The wallet credit is immediate, and the beneficiary transfer goes to Flutterwave and moves from pending to successful (or failed, with the provider's reason).
8. **Back as the customer**, the dashboard shows the new balances. In **Transactions**, open the split or transfer to see attempts and provider references, then download a **receipt** and a **statement**. Emails arrive for the salary, the split and the transfer.
9. Send **another pay-in in the same month**. It stays in the salary account (`cycle_already_split`), which shows that the automatic split doesn't run twice in one pay cycle. The customer can then use **Run Now**, review the split, and confirm it.
10. Back in the admin console, click **Check paydays** to run the payday report, and open a customer's ledger self-check to see that no transactions are unbalanced.

A real Monnify pay-in works too. Transfer to the reserved account with Monnify's bank simulator and the webhook credits and splits it the same way.

## Known limitations

- **Flutterwave payouts go to Flutterwave's test account by default** (when `PAYOUT_PROVIDER=flutterwave`). Flutterwave's sandbox can't resolve beneficiaries verified elsewhere, so transfers go to 044/0690000040 while the receipt keeps the beneficiary's details. Flutterwave also caps each test transfer at ₦50,000, and the test wallet must be topped up in its dashboard, or transfers fail (visibly, with the provider's reason, and can be retried or returned).
- **The admin pay-in is simulated.** It doesn't move money at Monnify. It uses the same confirmed-salary intake as a real webhook and is labelled `admin_test` everywhere.
- **The free Render tier sleeps when idle.** The first request is slow, and in-process timers (reconciliation, `PAYDAY_AUTORUN`) pause while it sleeps. The external daily cron covers this, and opening a transfer reconciles it on demand.
- **KYC uses provider test data.** Prembly and Dojah only accept their sandbox numbers, and Didit approvals are test results.
- **There's one admin**, configured by email, with no roles or multi-admin management.
- **Not built:** 2FA, device management, biometrics, account deletion, and moving or deleting wallets. Their Figma screens show "Not available yet".
- **Email.** Resend only delivers to arbitrary recipients from a verified sending domain. On Resend's shared test sender, mail only reaches the Resend account owner.
- **Pay cycle** is fixed to the calendar month in Africa/Lagos time.

## License

See [LICENSE](LICENSE).
