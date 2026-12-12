# PaySplit: tool choices and why

The brief asked for a working product built only on free tools and real provider sandboxes. It also said a smaller, correct slice beats a large, broken one. Every choice below was weighed against three questions. Does it keep the money correct and auditable? Can it run entirely on free tiers? Can I ship and debug it in a week?

## Languages and frameworks

### TypeScript (web, API and shared contracts)
One language across the stack means one set of types for every request and response. The `packages/contracts` workspace holds Zod schemas and response types that both apps import, so if the API changes a field, the web build breaks straight away instead of failing at runtime. Python or Go for the API would have meant maintaining that contract by hand, twice.

### Next.js 16 (App Router) + React 19
- The Figma is a set of pages (dashboard, split-rule builder, transactions, analytics, settings, admin). The App Router's file-based routes and nested layouts map straight onto that.
- Its `rewrites` let the browser call `/api/*` on the web origin while Next.js forwards to the API. Session cookies stay first-party and HTTP-only, and the API never needs to open CORS to browsers.
- I kept the styling in plain CSS with design tokens instead of a component kit, so the result could match the Figma closely, including the mobile layouts under 650px.
- Pages render their full layout straight away and fetch data in the browser, with skeleton placeholders sized like the content they stand in for (`loading.tsx` covers the dynamic detail routes). The dashboard and Manage Users are prerendered statically, so their shell is in the HTML and links to them are prefetched. This replaced full-page "Loading…" screens and needed no extra data library.

*Considered:* Vite + React Router. It's lighter, but I'd have had to build the proxy and deployment glue myself.

### Express 5 (API)
- A payments API should be easy to audit. Express keeps every hop visible: route → origin check → session → admin gate → body-size-limited JSON → Zod validation → controller → service. There's no hidden magic in the money path.
- Express 5 forwards rejected promises to the error handler, which removes a whole class of unhandled-rejection bugs.
- A long-lived Node process suits what PaySplit needs: webhooks, a two-minute transfer reconciliation timer, and a payday job.

*Considered:* NestJS, which has too much ceremony for a one-week build, and Next.js route handlers, which run as serverless functions with no timers. Keeping the money code on a separate host also makes the trust boundary clearer.

### Zod 4
One schema gives runtime validation (strict, so unknown keys are rejected), TypeScript types and JSON Schema. The OpenAPI spec is generated from these same schemas, so the docs can't drift from what the API accepts.

### pnpm workspaces
Fast, disk-efficient and strict about undeclared dependencies. Workspaces let the web app and API share `@paysplit/contracts` without publishing a package.

## Data and auth

### Supabase (Postgres + Auth), free tier
- **Postgres is the right place for money rules.** The double-entry ledger relies on transactions, unique indexes (one automatic split per pay cycle, one credit per provider reference) and a deferred constraint trigger that rejects any unbalanced transaction. Splits and payouts run as SQL functions, so the debit and credits commit together or not at all.
- **Row-level security** gives a second layer of authorization. Customer reads go through the user's own session, so even a bug in an API query can't return another user's rows.
- **Auth** handles email confirmation codes, password reset and session refresh, so I didn't have to build and secure my own identity service in a week. The API wraps it and issues HTTP-only cookies, so the browser never sees a token.
- The local stack (`supabase start`) gives the same Postgres, Auth and a Mailpit inbox offline, with migrations as plain SQL files under version control.

*Considered:* Firebase, which has no relational transactions or constraints for a ledger, and Neon + Auth.js, which would have meant more pieces to wire together for the same result.

## Payment, KYC and email sandboxes

| Need | Choice | Why this one |
|---|---|---|
| Dedicated collection account per user | **Monnify** sandbox | Reserved (virtual) accounts are a first-class Monnify product with a free sandbox, a bank simulator for deposits, and a transaction-lookup API. Every webhook is HMAC-verified and then re-confirmed with that lookup before any money is credited. |
| Sending money to beneficiaries | **Flutterwave** test mode | I tried the suggested options first. Paystack test mode refuses third-party transfers for starter businesses. Monnify disbursements are off by default on a sandbox (they need enabling and a review by Monnify) and then ask for an emailed OTP on every transfer, which an automatic split can't answer. Flutterwave's test transfers work, support lookup by reference (needed to resolve uncertain outcomes safely), and cost nothing. Because Flutterwave's sandbox can't resolve accounts verified through Paystack, the sandbox pays Flutterwave's documented test account by default while the transfer and receipt keep the beneficiary's own details (`FLUTTERWAVE_SANDBOX_DESTINATION=beneficiary` sends to the saved account instead). Open transfers are reconciled against Flutterwave every two minutes. **Update 2026-12-12:** Monnify approved Disbursements with the OTP switched off, so `PAYOUT_PROVIDER=monnify` now pays beneficiaries through Monnify (its calls go through a static-IP proxy, `MONNIFY_PROXY_URL`, because Monnify whitelists IPs and Render has none). Flutterwave and a clearly labelled `simulated` rail stay selectable behind the same payout port. |
| Bank list and account-name lookup | **Monnify** sandbox, **Kora** as fallback | Paystack was used first, but its test accounts (Paystack Test Bank `001`) exist only inside Paystack, so no other rail could pay them. Monnify now does lookup as well as payouts, so every account a customer verifies is one Monnify can pay. It uses the v2 name enquiry and the same static-IP proxy as payouts. Kora sits behind the same interface (`BANK_LOOKUP_PROVIDER=kora`). |
| Nigerian KYC: BVN/NIN + liveness | **Prembly** (default), **Dojah** | Both have free sandboxes with documented test numbers and a liveness endpoint. Supporting two behind one adapter showed the KYC layer isn't tied to one vendor, and it's a fallback if one sandbox is down. |
| International KYC + liveness | **Didit** | It's free in test mode and offers hosted ID verification, passive liveness and face match as one workflow. The server reads the decision directly, so the browser can't fake an approval. |
| Transactional email | **Resend** (hosted), **Mailpit** (local) | Resend has a free tier and a simple HTTPS API with no SMTP setup. Mailpit ships with the local Supabase stack, so emails can be checked offline. Emails are queued in an outbox table once per event, so a retry never sends a duplicate. |

All adapters refuse live keys (for example, only `FLWSECK_TEST-` or `test_sk_` prefixes are accepted), so a misconfiguration can't touch real money.

## Hosting

| Piece | Host | Why |
|---|---|---|
| Web | **Vercel** (free) | The native home for Next.js: preview deploys and deploys from `main`. |
| API | **Render** web service (free) | Runs a normal long-lived Node process (timers, webhooks) on a free tier with HTTPS. The trade-off is that it sleeps when idle, and the README covers how the daily cron and on-demand reconciliation make up for that. |
| Database + Auth | **Supabase** (free) | Covered above. |

## Testing and tooling

- **node:test + tsx.** Node's built-in test runner, run on TypeScript directly through tsx, with no Jest or Vitest configuration to maintain. The tests focus on the parts where a bug would cost money or trust: allocation rounding and ordering, payday dates in Lagos time, idempotency keys, transfer status mapping, signed lookups, webhook verification, the adapters' key checks, statement maths and CSV injection, the rate limiting, and a check that every route is in the OpenAPI spec, and that the committed spec is up to date.
- **TypeScript strict mode** in every package, and `pnpm typecheck` across the monorepo.
- **Swagger UI** (`swagger-ui-dist`) serves the API reference at `/docs` (dark theme) from the API itself, under a strict Content-Security-Policy with no CDN. The same spec is committed as `docs/openapi.yaml` through `pnpm --filter @paysplit/api openapi:export`, and a test fails if the committed file falls out of date, so graders can read it without running the API.
- **Figma** for the design source, **Git + GitHub** for version control, and **Claude Code** as a coding assistant for implementation and review.
