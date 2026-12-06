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

For a hosted sandbox, set the API's `WEB_ORIGIN` to the web app's exact origin, enable email confirmations, and configure confirmation and recovery email templates using `supabase/templates/`. Connect SMTP before testing with external inboxes. Hosted environments should use HTTPS.

## Beneficiary bank lookup

Beneficiary creation and bank-detail changes use a payments sandbox to look up accounts.
Add `PAYSTACK_TEST_SECRET_KEY` from API Keys & Webhooks in the Paystack test dashboard to
`apps/api/.env`. For Kora, set `BANK_LOOKUP_PROVIDER=kora` and add `KORA_TEST_SECRET_KEY`.
When the provider is unset, Paystack is the default and existing Kora-only configurations
continue to use Kora.

Set `SUPABASE_SECRET_KEY` to the local project's secret key from `supabase status -o env`.
Generate a separate `BENEFICIARY_LOOKUP_SECRET` with `openssl rand -hex 32`. Keep these
keys server-side and apply any pending local database migrations.

For sandbox QA, select **Paystack Test Bank** (code `001`) and look up `1000000001`.
Paystack’s sample lookup with a real bank code such as Zenith Bank counts toward its test-mode daily limit.

The lookup shows the resolved account name for confirmation before saving. A saved
Beneficiary shows the last four digits of its account number. Saving and editing
Beneficiaries changes the user's configuration.

## Identity verification sandbox

Copy the Prembly sandbox secret (`test_sk_…`) from **Integrations & API** into
`PREMBLY_TEST_SECRET_KEY` in `apps/api/.env`, then restart the Express API.
Sign in with an email-confirmed account and open onboarding to try the BVN, NIN,
and liveness sample checks. They use built-in samples and leave KYC pending.
