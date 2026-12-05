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
