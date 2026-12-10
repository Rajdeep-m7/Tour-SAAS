# Setting up for development

## You need

- Node 20 or newer (22 is fine)
- pnpm 11 (`npm i -g pnpm`)
- MongoDB running locally, or a connection string. The API starts without one and reports the
  database as `disconnected` on `/api/health`.

## First run

```bash
pnpm install
cp apps/api/.env.example apps/api/.env     # Windows: copy apps\api\.env.example apps\api\.env
# edit apps/api/.env: set MONGO_URI and JWT_SECRET (32+ random characters; the .env.example shows a command to make one)
# optional: PLATFORM_ADMIN_PHONES and PLATFORM_ADMIN_PASSWORD turn on the platform admin at http://localhost:3000/platform/login
pnpm dev                                   # api on :8100, web on :3000
```

Check it works: open <http://localhost:3000>, then <http://localhost:3000/api/health>
(the web app forwards `/api/*` to the API).

## Everyday commands

| Command | What it does |
|---|---|
| `pnpm dev` | api and web together |
| `pnpm dev:api` / `pnpm dev:web` | one at a time |
| `pnpm typecheck` | TypeScript across the workspace |
| `pnpm lint` | ESLint, plus the architecture rules (module layers, tiers, no cycles) |
| `pnpm test` | Vitest |
| `pnpm check` | typecheck, lint and test together; run before pushing |
| `pnpm build` | production builds of api and web |
| `pnpm smoke` | builds the API, starts the built server and checks it answers (catches a bundle that builds but cannot start) |
| `pnpm format` | Prettier |

## Tests need MongoDB

The API tests run against a real MongoDB at `mongodb://127.0.0.1:27017/toursaas_test`. They create and **drop only that database**, and refuse to run if `MONGO_URI` points anywhere else. Without a local MongoDB, the API tests fail.

## Logging in during development

Login codes are delivered by WhatsApp in production. In development the code is **also printed in the API console** (a `DEV login code` line), in addition to the real WhatsApp send, so you can log in without waiting for a message and even if delivery fails. Until the WhatsApp sender is added, the console is the only delivery. In production codes are never logged, and the console-only sender is refused.

## Settings

API settings are validated when the server starts; a bad value stops it with a clear message.
See [`apps/api/.env.example`](../apps/api/.env.example) for every setting. Never commit `.env`.

## Windows note

Next.js "standalone" output needs symlinks, which Windows blocks without admin or Developer
Mode, so it is switched off on Windows in `apps/web/next.config.ts`. Linux and Docker builds
use it.
