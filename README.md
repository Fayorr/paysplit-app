# PaySplit

PaySplit allocates confirmed salary payments to Wallets and Beneficiaries using rules the user configures.

## Local development

Use Node.js 22.13 or later in the Node 22 LTS line, or Node.js 24 and later, with pnpm 10.

```sh
pnpm install
pnpm dev
```

Open the web app at `http://localhost:3000`. The API listens on `http://127.0.0.1:4000`; its health check is also reachable through the web app at `http://localhost:3000/api/health`.

Run `pnpm typecheck` and `pnpm build` to check both apps. Copy each app's `.env.example` to `.env` to override its local defaults.

## Structure

- `apps/web` contains the Next.js pages, UI features and API client.
- `apps/api` contains the Express API. Middleware handles HTTP concerns, controllers translate requests and responses, and feature services own business logic.
- `packages/contracts` contains the request schemas and response types shared by the API and web app.

## Email authentication sandbox

With Docker running, start the local database, Auth, API gateway and mail inbox:

```sh
npx supabase@3.5.0 start -x realtime,storage-api,imgproxy,postgres-meta,studio,edge-runtime,logflare,vector,supavisor
```

Copy `apps/api/.env.example` to `apps/api/.env` and set `SUPABASE_PUBLISHABLE_KEY` to the local project's publishable key from `npx supabase@3.5.0 status`. The Express API uses the Auth provider to verify credentials and issues HTTP-only session cookies. The local signup and reset emails appear at `http://localhost:54324`.

If the local stack is already running when you pull a schema change, run `npx supabase@3.5.0 migration up` to apply pending migrations locally while retaining existing users and data.

To deliver local Supabase Auth codes through Gmail, enable 2-Step Verification
on the Google account and create a Google app password. Put the app password
without spaces in the ignored `supabase/.env` file. Use the same Gmail address
for the SMTP username and sender.

```dotenv
SUPABASE_AUTH_EMAIL_SMTP_ENABLED=true
SUPABASE_AUTH_EMAIL_SMTP_HOST=smtp.gmail.com
SUPABASE_AUTH_EMAIL_SMTP_PORT=587
SUPABASE_AUTH_EMAIL_SMTP_USER=your-address@gmail.com
SUPABASE_AUTH_EMAIL_SMTP_PASS=
SUPABASE_AUTH_EMAIL_SMTP_ADMIN_EMAIL=your-address@gmail.com
SUPABASE_AUTH_EMAIL_SMTP_SENDER_NAME=PaySplit
```

Stop and start the local Supabase stack to apply the settings. Sign-up and
password recovery continue to use the six-digit code templates in
`supabase/templates/`. Set `SUPABASE_AUTH_EMAIL_SMTP_ENABLED=false` and
restart the stack to use the local test inbox again.

For a hosted sandbox, set the API's `WEB_ORIGIN` to the web app's exact HTTPS
origin, enable email confirmations, and configure the email templates and
custom SMTP in the hosted project's Auth settings.

## Beneficiary bank lookup

Beneficiary creation and bank-detail changes use a payments sandbox to look up accounts.
Add `PAYSTACK_TEST_SECRET_KEY` from API Keys & Webhooks in the Paystack test dashboard to
`apps/api/.env`. For Kora, set `BANK_LOOKUP_PROVIDER=kora` and add `KORA_TEST_SECRET_KEY`.
When the provider is unset, Paystack is the default and existing Kora-only configurations
continue to use Kora.

Set `SUPABASE_SECRET_KEY` to the local project's secret key from `supabase status -o env`.
Generate a separate `BENEFICIARY_LOOKUP_SECRET` with `openssl rand -hex 32` if you
want to manage the signing key separately. When it is absent, the enabled
PaySplit sandbox derives a signing key for lookup confirmations from its
server-side Supabase secret. Keep keys server-side and apply pending migrations.

For sandbox QA, select **Paystack Test Bank** (code `001`) and look up `1000000001`.
An enabled PaySplit sandbox offers this sample when the Paystack Test Secret Key
is absent. Configure the test key to use the full Paystack bank list.
Paystack’s sample lookup with a real bank code such as Zenith Bank counts toward its test-mode daily limit.

The lookup shows the resolved account name for confirmation before saving. A saved
Beneficiary shows the last four digits of its account number. Saving and editing
Beneficiaries changes the user's configuration.

## Identity verification sandbox

Set the Nigerian verification provider in `apps/api/.env` and restart Express
after changing it. Sandbox progress is tracked separately per provider.

- **Dojah:** Copy the App ID and secret key from the **Sandbox** app into
  `DOJAH_SANDBOX_APP_ID` and `DOJAH_SANDBOX_SECRET_KEY`. Set
  `NIGERIA_IDENTITY_PROVIDER=dojah`.
- **Prembly:** Copy the sandbox secret (`test_sk_…`) from **Integrations & API**
  into `PREMBLY_TEST_SECRET_KEY`. Set `NIGERIA_IDENTITY_PROVIDER=prembly`.
  Prembly is the default when the provider setting is empty.

Sign in with an email-confirmed Nigerian profile and open onboarding to try the
BVN, NIN, and liveness sample checks. Type the test number shown for the active
provider or select **Use sample number**. A successful ID check opens liveness.
Completing the liveness sample offers the setup checklist.

For international profiles, use [Didit Console](https://business.didit.me/) in
**Test mode**. Create a user verification workflow with ID Verification, Passive
Liveness, and Face Match. Copy the test application's API key and the workflow
ID into `apps/api/.env` and restart Express.

```dotenv
DIDIT_SANDBOX_API_KEY=
DIDIT_SANDBOX_WORKFLOW_ID=
```

Apply the local migrations and select a country other than Nigeria in Profile
Basics. PaySplit opens Didit's hosted sandbox, then reads the decision through
the server after the user returns. If Didit restricts callback domains, allow
the exact `WEB_ORIGIN` such as `http://localhost:3000`. The local flow uses a
server-side status check and needs no webhook secret. Sandbox approvals are
shown as test results.

## Monnify sandbox collections

Keep the test API key, secret key and contract code in `apps/api/.env`. Set
`MONNIFY_TEST_WEBHOOK_TOKEN` to a fresh value generated by `openssl rand -hex 32`.
With the Express API and database running, set **Developer → Webhook URLs →
Transaction completion** in Monnify Test Mode to the HTTPS API URL followed by
`/webhooks/monnify/sandbox/<token>`. Treat the full callback URL as a credential.

PaySplit confirms each successful collection with Monnify before writing a sandbox
receipt. Use an official test card to check webhook delivery and the bank simulator
to test reserved-account deposits. A signed local fixture can exercise notification
handling. A card receipt does not fund a salary account and a receipt alone does not
credit a balance or trigger a transfer.

### Sandbox deposit and disbursement console

Run the local Supabase migrations and add `MONNIFY_SANDBOX_ADMIN_EMAIL` to
`apps/api/.env` with the verified email of your local PaySplit account. Restart
Express and sign in with that account.

On Render, opt in with `PAYSPLIT_HOSTED_SANDBOX=true` and set
`MONNIFY_SANDBOX_ADMIN_EMAIL` to the verified email of the hosted admin account.
Use the HTTPS Supabase URL and frontend origin with the Monnify test credentials.
Only that verified account can open the admin console and credit test customers.

1. Open **Manage Users** in `/admin` and select a customer who has completed
   sandbox identity and liveness checks.
2. Use **Set up sandbox account** if the customer has no reserved account.
   PaySplit provisions it with Monnify sandbox sample data.
3. Choose **Fund sandbox** and confirm the simulated deposit. The credited test
   balance appears on that customer's `/dashboard`.
4. As the customer, open **Disbursements**, select one of your saved
   beneficiaries, and simulate a disbursement. The debit and activity entry are
   written together, and the database rejects any debit above the test balance.

### Confirmed salary, automatic split and payouts

A salary is credited only when it is confirmed (PRD FR-07, FR-08, FR-18, §9.1):

- **Monnify notification:** the webhook verifies the payment with Monnify's
  transaction lookup, records the receipt, matches the reserved account to its
  customer and credits the salary account.
- **Admin test pay-in (FR-32):** **Fund sandbox** on a verified customer sends a
  test pay-in through the same confirmed-salary intake. Each pay-in is recorded
  in `admin_pay_ins` with the admin, amount, time, reference and split result,
  and listed under **Test Pay-ins and Splits** on `/admin`.

Both paths call `creditConfirmedSalary` (`apps/api/src/modules/salary-intake`).
The deposit id is a UUIDv5 of the provider reference, and the reference is
unique in the ledger, so duplicate notifications never credit or split twice.
The customer's active rules then run automatically on that payment
(`trigger = automatic`; Run Now records `manual`). Each pay cycle (Lagos
calendar month) gets one automatic split, enforced by a unique index: a second
payment in the same month stays in the salary account until the customer uses
Run Now. With no active rules, the salary stays in the salary account.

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
each test transfer is limited to ₦50,000; otherwise transfers fail and show the
provider's reason.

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

