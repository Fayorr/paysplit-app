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

### Payday automation

On each customer's payday, PaySplit can fund their sandbox salary account with
their saved monthly salary and run their split with the active rules. A customer
is processed when they have completed sandbox KYC, have a linked sandbox
account, a saved monthly salary and a payday, and today in Africa/Lagos is on or
after this month's payday. Paydays 29–31 move to the last day of shorter months.

Each run is idempotent. The deposit id is a UUIDv5 derived from the customer and
month (`YYYY-MM`), so a repeated run reuses the same ledger entry, and a month
whose deposit has already been split is skipped. Calling it several times a day
is safe.

There are three ways to trigger it:

- **Admin console:** select **Run payday automation** on the `/admin` overview.
  A summary lists who was funded, split or skipped, with the reason.
- **External cron (recommended on Render):** set `PAYDAY_CRON_SECRET` on the API
  and call it once a day, for example from a Render Cron Job:

  ```bash
  curl -fsS -X POST -H "Authorization: Bearer $PAYDAY_CRON_SECRET" https://<api-host>/internal/payday-runs
  ```

  The route returns 404 when `PAYDAY_CRON_SECRET` is unset and 401 for a wrong
  token. The token is compared in constant time.
- **In-process timer:** set `PAYDAY_AUTORUN=true` to check hourly inside the API
  process. Hosts that sleep idle services, such as Render's free tier, can miss
  runs, so prefer the external cron there.

The console posts simulated entries to a separate PaySplit ledger. Monnify
provider receipts continue to be verified and recorded separately. Actual
Monnify disbursements require a funded merchant wallet and any OTP authorization
enabled for that wallet.
