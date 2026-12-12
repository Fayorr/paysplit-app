# PaySplit project context

## Product

PaySplit is a salary-allocation application. A user receives a confirmed salary deposit, then distributes it across savings wallets and external beneficiaries using configurable split rules. The current product is a sandbox-first build for validating onboarding, identity checks, salary collections, wallet balances, split execution, and financial activity history.

## Repository layout

This is a pnpm monorepo.

- `apps/web` is the Next.js frontend. It contains pages, feature components, styling, browser API clients, and public assets.
- `apps/api` is the Express TypeScript backend. Routes handle HTTP wiring, controllers translate requests and responses, middleware handles authentication and request concerns, and services/repositories contain business logic and persistence access.
- `packages/contracts` contains shared TypeScript and Zod contracts used by both applications.
- `supabase/migrations` contains the PostgreSQL schema and database functions.
- `supabase/templates` contains the local Supabase Auth email templates.

## Main user flows

1. Sign up and verify the email through Supabase Auth.
2. Complete Profile Basics. Nigeria uses BVN or NIN sandbox verification. Other countries use the configured international provider and liveness workflow.
3. Complete the sandbox liveness step.
4. Set a monthly salary and payday.
5. Create wallets or beneficiaries.
6. Create split rules. New rules begin as `draft` and require explicit activation. Active rules are used automatically in the monthly allocation summary and when a sandbox split runs. Rules can be paused.
7. Receive a simulated salary deposit through the restricted sandbox console.
8. Run a sandbox split. The salary account is debited and wallet or beneficiary activity is recorded in the same database transaction.

The Preview split dialog is an isolated what-if calculation. It does not control the monthly salary summary or activate rules.

## Authentication and authorization

Supabase Auth owns accounts, email confirmation, sessions, and password recovery. The Express API uses HTTP-only session cookies and requires a verified session for protected customer routes.

The admin console is sandbox-only. In local development, it is available when the local Supabase and web origins are used. In a hosted deployment, it requires:

- `PAYSPLIT_HOSTED_SANDBOX=true`
- an HTTPS `SUPABASE_URL`
- an HTTPS `WEB_ORIGIN`
- a verified account whose email matches `MONNIFY_SANDBOX_ADMIN_EMAIL`

The admin account is restricted to test customer management and simulated deposits. It cannot execute real provider payouts.

## Providers

- Paystack is the default beneficiary bank lookup provider. A hosted sandbox without `PAYSTACK_TEST_SECRET_KEY` exposes the branded Paystack Test Bank sample, code `001`, account `1000000001`, and account name `Paystack Test Recipient`. A configured Paystack test secret enables the full test bank catalogue.
- Kora remains available through `BANK_LOOKUP_PROVIDER=kora` and `KORA_TEST_SECRET_KEY`.
- Dojah and Prembly support Nigerian sandbox identity verification. Select the active provider with `NIGERIA_IDENTITY_PROVIDER`.
- Didit supports international identity verification and liveness through `DIDIT_SANDBOX_API_KEY` and `DIDIT_SANDBOX_WORKFLOW_ID`.
- Monnify supports the sandbox collection flow and webhook verification. The local admin console uses a separate PaySplit sandbox ledger for deterministic deposits and disbursements.

Provider credentials are server-side secrets. Never commit `.env` files or print secret values in logs, chat, tests, or deployment output.

## Local development

Requirements are Node.js 22.13+ in the Node 22 LTS line or Node.js 24+, plus pnpm 10.

```sh
pnpm install
pnpm dev
```

The frontend runs at `http://localhost:3000`. The API runs at `http://127.0.0.1:4000`. The frontend proxies health checks through `/api/health`.

Useful checks:

```sh
pnpm typecheck
pnpm build
cd apps/api && node --import tsx --test test/*.test.ts
```

Copy `apps/api/.env.example` to `apps/api/.env` and fill in the local Supabase keys. Start the local Supabase stack before using Auth or database-backed flows. Apply new migrations with `npx supabase@3.5.0 migration up` when the local stack is already running.

## Deployment

The frontend is deployed to Vercel from `main`. Frontend-only changes do not require a Render deployment.

The Express API is hosted on Render. Backend changes require a Render deploy. Hosted sandbox access must be enabled deliberately with `PAYSPLIT_HOSTED_SANDBOX=true` and the production values for Supabase, the web origin, provider test credentials, and `MONNIFY_SANDBOX_ADMIN_EMAIL`.

## Git workflow

Use feature branches named `feat/...`. Keep commits small and focused. A normal workflow is:

```sh
git switch -c feat/short-description
git add <focused-files>
git commit -m "Describe one focused change"
git push -u origin feat/short-description
git switch main
git pull --ff-only origin main
git merge --no-ff feat/short-description
git push origin main
```

Run type checks and the relevant tests before merging. Do not merge secrets, local `.env` files, generated build output, or temporary QA fixtures.

## Current implementation notes

- Split-rule summaries use the saved monthly salary and active rules immediately after page load. Preview values remain local to the preview dialog.
- The Paystack Test Bank fallback is intentionally limited to the documented sample account when no Paystack test secret is configured.
- Sandbox ledger operations are test-only and do not imply that a real Monnify account has been debited.
- The repository may contain unpushed feature-branch commits during active work. Check `git status`, branch name, and deployment state before making further changes.

## Admin console

### Entry points

- `/admin/login` is the admin sign-in page. It uses the same Supabase Auth account and session cookies as the customer app.
- `/admin` is the overview dashboard.
- `/admin/users` is the full employee/customer list.
- `/admin/users/[id]` is the customer detail view.
- `/admin/settings` is the admin profile and sign-out page.

The admin layout first calls `GET /admin/session`. If the account is not the configured verified sandbox admin, the API returns an authorization error and the UI sends the user back to admin login. The API middleware order is important. Browser-request protection runs first, then verified-session authentication, then the sandbox-admin email check. A frontend link alone never grants admin access.

### Admin overview

The overview is designed around sandbox operations and customer support. It provides:

- Total users and a link to the complete user list.
- Verified users and the sandbox verification rate.
- Pending verification count.
- Total salary paid: Monnify sandbox receipts plus simulated deposits (admin funding and payday automation).
- A recent users table with name, email, join date, verification state, email state, and a customer-detail action.
- Recent salary payments with reference, a Monnify or Simulated source label, amount, confirmation date, linked employee, and a receipt detail dialog.
- A `Run payday automation` action that funds and splits every customer whose payday has arrived, then shows a funded / split / skipped summary.
- A `Fund Sandbox Account` action that leads to verified customers who can receive a simulated deposit.

The user list supports search by name, email, or country and filters for All, Verified, and Unverified. Pagination is handled in the frontend after the API returns the admin overview data.

### Customer detail view

The customer detail page shows the selected account, email, country, join date, sandbox verification status, active wallet count, saved beneficiary count, active rule count, and expected payday. It has five tabs.

1. **Transactions** shows salary payments (Monnify receipts and simulated deposits, each labelled by source) and the separate PaySplit sandbox activity ledger. Credits are displayed as simulated deposits. Debits are displayed as simulated wallet allocations or simulated beneficiary disbursements. The available sandbox balance is shown in the panel footer.
2. **Split** lists each rule, destination, allocation method, priority, creation date, and lifecycle status.
3. **Wallets** shows wallet cards, categories, targets, descriptions, creation dates, and wallet activity status.
4. **Beneficiary** lists recipient name, bank, masked account number, category, and date added.
5. **Profile & Verification** shows masked salary-account and phone details, monthly salary, email confirmation, identity verification, and biometric liveness state.

The detail page never exposes full bank-account numbers, identity numbers, API credentials, or provider secrets. It reads customer data through the server-side Supabase service client after the admin authorization check.

### Sandbox funding action

The funding action is available only when the customer has completed sandbox identity and liveness checks. For an eligible customer without a linked salary account, the action is `Set up sandbox account`. It creates or links a deterministic Monnify test account record. Once linked, the action becomes `Pay Salary`.

Funding is a two-step confirmation flow.

1. The dialog loads the customer's sandbox ledger and displays the bank name, masked last four digits, and current available test balance.
2. The admin enters an amount between more than `₦0` and `₦10,000,000`, then reviews it.
3. The admin confirms the simulated deposit.
4. The API records the deposit with an idempotency reference and returns the refreshed ledger.
5. The overview, customer detail, and customer dashboard refresh from the updated data.

The action calls `GET /admin/users/:id/sandbox`, `POST /admin/users/:id/sandbox/account`, and `POST /admin/users/:id/sandbox/deposits`. Funding eligibility is checked again inside the service layer, so a customer cannot be funded by bypassing the UI. A customer must complete the sandbox KYC stage before a test account can be set up or funded.

### Confirmed salary, automatic split and payouts

A salary is credited only when it is confirmed (PRD FR-07, FR-08, FR-18, §9.1):

- **Monnify notification:** the webhook verifies the payment with Monnify's
  transaction lookup, records the receipt, matches the reserved account to its
  customer and credits the salary account.
- **Admin test pay-in (FR-32):** **Pay Salary** on a verified customer sends a
  test pay-in through the same confirmed-salary intake. Each pay-in is recorded
  in `admin_pay_ins` with the admin, amount, time, reference and split result,
  and listed under **Test Pay-ins and Splits** on `/admin`.

Both paths call `creditConfirmedSalary` (`apps/api/src/modules/salary-intake`).
The deposit id is a UUIDv5 of the provider reference, and the reference is
unique in the ledger, so duplicate notifications never credit or split twice.
The customer's active rules then run automatically on that payment
(`trigger = automatic`; Run Now records `manual`). Each pay cycle gets one
automatic split, enforced by a unique index on `(user_id, pay_cycle)`. For
Monnify payments the cycle is the Lagos calendar month, so a second employer
payment in the same month stays in the salary account until the customer uses
Run Now. Each admin Pay Salary is its own cycle (`admin:<deposit id>`), so it
always splits straight away. A deposit is never split twice. With no active
rules, the salary stays in the salary account.

The customer's Split Rules page has Run Now, Preview split and Add New Rule.
The link to Sandbox disbursements lives under Account Details on Profile &
Settings.

A split's status follows its transfers (FR-19): pending while any transfer is
open, successful when every allocation landed, partially completed when some
did, failed when none did. Dashboard, analytics and statements count a
beneficiary transfer as sent only after the provider settles it; money still in
flight or held after a failure is reported separately.

Beneficiary allocations become **real Flutterwave test-mode transfers**
(`FLUTTERWAVE_TEST_SECRET_KEY`, test keys only). Paystack test mode refuses
third-party transfers for starter businesses, so Flutterwave is the payout rail.
Each attempt has its own idempotency reference (`PS_<transfer>_A<n>`). A timeout
or unclear answer is recorded as uncertain and looked up by reference before any
resend; a new reference is used only after the provider confirms the previous
attempt failed. Failed transfers keep their money in payout clearing until the
customer retries or returns it to the salary account. Open transfers are
reconciled every two minutes in-process and by the daily payday call.

Beneficiaries are verified with Paystack test accounts, which Flutterwave's
sandbox cannot resolve, so by default the sandbox pays Flutterwave's documented
test account (044 / 0690000040) and keeps the beneficiary's details on the
transfer and receipt. Set `FLUTTERWAVE_SANDBOX_DESTINATION=beneficiary` to send to
the saved account instead. The Flutterwave test wallet must have a balance and
each test transfer is limited to ₦50,000. Before sending, PaySplit reads the NGN
payout balance (`GET /v3/balances/NGN`): a transfer the balance cannot cover
stays pending with "Waiting for funds" instead of burning an attempt, and a
transfer Flutterwave failed for insufficient funds is retried automatically by
the 2-minute reconcile once the balance covers it. Flutterwave has no API to top
up the test balance: do it on the dashboard in test mode (Balances > Top up >
NGN > Pay with Bank, any test bank, OTP 12345). On some test accounts that
dialog fails with "merchantId is not allowed to be empty"; then set
`FLUTTERWAVE_SANDBOX_OUTCOME=success` so transfers use Flutterwave's mock-success
references, which skip the balance check here and are retried automatically.

#### Payout providers

Payouts go through a provider port (`apps/api/src/integrations/payouts`).
`PAYOUT_PROVIDER` picks the rail for new attempts: `flutterwave` (default),
`monnify` or `simulated`. The attempt reference names its rail
(`PS_…` Flutterwave, `MNFYD_PS_…` Monnify, `SIM_PS_…` simulated), so an attempt
already sent is always reconciled with the provider it went to, and a failed
transfer retried after switching goes out on the new rail.

- **Monnify Disbursements** (`POST /api/v2/disbursements/single`, status via
  `/single/summary`, balance via `/wallet-balance`) uses the collection keys plus
  `MONNIFY_TEST_WALLET_ACCOUNT_NUMBER`. The Monnify account needs Disbursements
  enabled (Settings > Preferences, reviewed by Monnify) and support must switch
  off the per-transfer emailed OTP; until then Monnify answers
  `PENDING_AUTHORIZATION` and the transfer waits with "Waiting for Monnify OTP
  approval". Destination names are checked with Monnify's v2 name enquiry
  (`GET /api/v2/disbursements/account/validate`; v1 is retired). Paystack Test
  Bank (`001`) beneficiaries cannot be resolved by Monnify, so they fail with a
  clear message unless `MONNIFY_SANDBOX_DESTINATION=<bankCode>:<account>` names
  a real account to pay instead. Monnify only accepts disbursement calls from
  whitelisted static IPs, and Render's outbound IPs are shared ranges, so set
  `MONNIFY_PROXY_URL` to a static-IP proxy (Fixie, QuotaGuard Static): every
  Monnify call then tunnels through it (`integrations/monnify/proxy.ts`), and
  the proxy's two IPs are the ones to give Monnify.
- **Simulated** is a demo fallback: every transfer settles as successful
  (`SIMULATED_SUCCESS`) through the normal ledger, receipt and email path, and
  the transaction panel, receipt and email say it was simulated and no money moved.

### Double-entry ledger

Every movement posts balanced legs to `ledger_entries` in the same database
transaction (a deferred constraint trigger rejects an unbalanced transaction).
Accounts: `salary`, `wallet:<id>`, `payout_clearing`, `beneficiary_payouts` and
`external_collections`. Salary and wallet balances, insights and statements are
derived from these legs. Entries are append-only; a returned transfer posts a
reversal rather than editing history. `GET /admin/users/:id/ledger` returns a
self-check (unbalanced transactions, totals, balances per account).

### Payday check

The expected payday is an estimate and never moves money. The payday check
(**Check paydays** on `/admin`, `POST /internal/payday-runs` with
`PAYDAY_CRON_SECRET`, or hourly with `PAYDAY_AUTORUN=true`) reports for each
customer whether this month's salary was **received**, is **still awaited**, or
is **not yet due**, and reconciles open transfers. The customer's payday card
shows "Salary still awaited" until a confirmed payment arrives.

### Receipts, statements, emails, audit and rate limits

- Transactions: filter by type, status and date; open a transaction to see its
  provider reference, transfer attempts, and Retry or Return actions.
- Receipts (PDF) for successful movements: `GET /monnify-sandbox/receipts/:id`.
- Statements for a period as CSV or PDF: `GET /monnify-sandbox/statement?from&to&format=csv|pdf`.
  Opening + received + returned - allocations - transfers = closing.
- Transactional emails (salary received, split summary, transfer receipt,
  failed-transfer alert) are queued once per event in `notification_outbox`.
  They send through Resend (`RESEND_API_KEY`, `EMAIL_FROM`) or, locally, Mailpit
  (`EMAIL_DEV_MAILPIT_URL=http://127.0.0.1:54324`). Customers manage optional
  emails in Settings; failed-transfer alerts are mandatory.
- Sensitive actions are written to `audit_log` (pay-ins, splits, payouts,
  retries, returns, admin views and profile changes) and shown on `/admin`.
- Rate limits: 20/min per IP on credential endpoints, 30/min on money-moving
  requests, 20/min on downloads, 120/min on the Monnify webhook.

### Admin settings

Admin settings allow the configured admin to update first name, last name, and contact phone in Supabase Auth metadata. The page also provides the signed-in account details and sign-out action. It does not provide a password field or a way to change the designated admin email. Password recovery remains a Supabase Auth flow.

## Customer dashboard and financial activity

The customer dashboard reads a consolidated sandbox insight response. It displays the salary-account balance, split allocation totals, total wallet balances, expected next payday, salary cash-flow chart, salary partition chart, recent activity, and wallet cards. Transactions and wallet pages use the same recorded activity data, so a successful split should update all three surfaces after their data hooks reload.

The sandbox ledger has separate movement kinds for simulated deposits, simulated wallet allocations, and simulated beneficiary disbursements. A deposit increases the salary-account ledger balance. A split debits the salary account and credits the selected destinations. A direct disbursement debits the salary account and records the beneficiary movement. The database function rejects an operation when the available balance is insufficient.

Provider-confirmed Monnify collection receipts and local simulated ledger movements are deliberately stored as distinct concepts. A payment provider notification is not treated as a customer balance credit until the collection is verified and recorded by the API. A local admin deposit is a deterministic test fixture and does not move money at Monnify.

## Split-rule lifecycle

Split rules are destination-specific. A wallet rule references a wallet ID. A beneficiary rule references a beneficiary ID. Each rule stores a name, allocation method, amount or percentage, priority, timestamps, and status.

- `draft` means the rule is saved but excluded from automatic allocations.
- `active` means the rule participates in the monthly allocation planner and sandbox split execution.
- `paused` means the rule remains saved but is excluded until resumed.

Activation requires completed sandbox KYC and liveness. The activation dialog previews the rule's effect on a sandbox salary before the status changes to `active`. The Split Rules page then calculates the monthly allocation summary from the saved salary and active rules during normal page load. Opening `Preview split` is optional and only changes the temporary sample calculation inside that dialog.

The planner applies rules in priority order and reports allocated amount, remaining salary, and per-destination amounts. The salary baseline is the user's saved monthly salary. If no salary exists, the page links to salary setup. If no rule is active, it shows the monthly salary and explains that a rule must be activated.

## API route map

The Express API is organized by feature modules.

- `/health` provides the health check.
- `/auth` handles sign-up, sign-in, sign-out, session refresh, and password recovery.
- `/profile` reads and updates profile basics.
- `/identity-verification` handles Nigerian sandbox checks, international verification sessions, liveness progress, and provider status.
- `/salary-preferences` stores monthly salary and payday preferences.
- `/wallets` creates, updates, lists, and archives wallets.
- `/beneficiaries` lists beneficiaries, lists banks, performs account lookup, and creates or updates recipients.
- `/split-rules` creates rules, edits rules, changes lifecycle status, and returns the allocation overview.
- `/monnify-sandbox` reads sandbox balances, activity, and simulates customer disbursements.
- `/webhooks/monnify` receives and verifies Monnify sandbox callbacks.
- `/admin` contains the restricted admin session, overview, customer details, sandbox account setup, sandbox funding, payday automation, and admin settings routes.
- `/internal/payday-runs` is the cron entry point for payday automation, protected by `PAYDAY_CRON_SECRET`.

Protected routes use the browser-request middleware, then the verified Supabase session middleware. Admin routes add the sandbox-admin middleware. Request schemas are defined in `packages/contracts` and validated before controllers invoke services.

## Database responsibilities

Supabase PostgreSQL stores customer profiles, salary preferences, wallets, beneficiaries, split rules, identity-verification progress, Monnify sandbox accounts, collection receipts, sandbox ledger movements, and activity summaries. Database migrations are timestamped under `supabase/migrations` and should be applied in order.

Important invariants are enforced in both the API and database layer.

- Customer records are owner-scoped by authenticated user ID.
- Admin reads use the service client only after the sandbox-admin check.
- Split execution and balance changes are atomic.
- A ledger debit cannot exceed the available test balance.
- Rule status changes are explicit and validated against KYC requirements.
- Bank confirmations are signed, expire, and are bound to the account and owner that requested them.

## Environment reference

The complete starter list is in `apps/api/.env.example`. The most important settings are:

| Variable | Purpose |
| --- | --- |
| `PORT`, `HOST`, `WEB_ORIGIN` | Express listener and browser-origin configuration |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Browser-safe Supabase key used by the server-side auth integration |
| `SUPABASE_SECRET_KEY` | Server-only Supabase service key |
| `PAYSPLIT_HOSTED_SANDBOX` | Explicit opt-in for hosted admin and deterministic sandbox actions |
| `BANK_LOOKUP_PROVIDER` | Optional bank provider override such as `kora` |
| `PAYSTACK_TEST_SECRET_KEY` | Optional Paystack test key for the full bank catalogue |
| `KORA_TEST_SECRET_KEY` | Kora test lookup secret |
| `BENEFICIARY_LOOKUP_SECRET` | Optional independent signing secret for lookup confirmations |
| `NIGERIA_IDENTITY_PROVIDER` | `dojah` or `prembly` for Nigerian sandbox identity checks |
| `DOJAH_SANDBOX_APP_ID`, `DOJAH_SANDBOX_SECRET_KEY` | Dojah sandbox credentials |
| `PREMBLY_TEST_SECRET_KEY` | Prembly sandbox credential |
| `DIDIT_SANDBOX_API_KEY`, `DIDIT_SANDBOX_WORKFLOW_ID` | Didit international verification configuration |
| `MONNIFY_TEST_API_KEY`, `MONNIFY_TEST_SECRET_KEY`, `MONNIFY_TEST_CONTRACT_CODE` | Monnify sandbox integration credentials |
| `MONNIFY_TEST_WEBHOOK_TOKEN` | Secret token in the Monnify sandbox callback URL |
| `MONNIFY_SANDBOX_ADMIN_EMAIL` | Exact verified email allowed to operate the sandbox admin console |
| `PAYDAY_CRON_SECRET` | Optional bearer token that enables `POST /internal/payday-runs` for a daily cron |
| `PAYDAY_AUTORUN` | Optional; `true` runs payday automation hourly inside the API process |

Only public frontend configuration belongs in the web app environment. All provider secrets and the Supabase service key belong in the API environment. Render and Vercel environment settings should be updated independently according to which app changed.

## Troubleshooting guide

### Admin page says the service is unavailable

Check the API health endpoint, the web app's API origin, `PAYSPLIT_HOSTED_SANDBOX`, exact HTTPS origins, and `MONNIFY_SANDBOX_ADMIN_EMAIL`. The signed-in email must be verified and must match the configured value case-insensitively. A missing or invalid hosted-sandbox flag should deny admin access by design.

### Bank lookup says Paystack is not configured

In the hosted sandbox, the fallback sample is available only for bank code `001` and account `1000000001`. A full bank list requires `PAYSTACK_TEST_SECRET_KEY` on the API service. The browser must be signed in with a verified account before the bank routes are reachable.

### A customer cannot be funded

The customer's email must be confirmed and the sandbox identity progress must be `complete`, including liveness. The admin must use the configured sandbox admin account. Set up the customer's sandbox account before entering a deposit amount.

### A rule remains Draft

Draft is the saved initial state. Open the rule action and explicitly activate it. Activation requires the customer's sandbox KYC and liveness completion. Draft and paused rules do not appear in automatic monthly allocations.

### Dashboard activity did not change after a split

Confirm that the split request succeeded, then refresh the dashboard, Transactions, and Wallets pages. Check the sandbox ledger response and available balance. If the balance changed but a chart did not, inspect the frontend data hook and cache invalidation. If the balance did not change, inspect the API response and the database function that records the atomic split.

### Hosted frontend changed but the API was not redeployed

Frontend-only changes can deploy through Vercel without touching Render. Any change under `apps/api`, `packages/contracts` used by the API, or `supabase/migrations` requires the API/database deployment path to be checked separately.
