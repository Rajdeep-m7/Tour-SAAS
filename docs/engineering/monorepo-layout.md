# Monorepo layout

pnpm workspace with Turborepo. Package scope is `@toursaas/*`.

```
apps/
  api/          Express 4, Mongoose, zod, pino, helmet. Bundled with esbuild.
    src/
      config/   env (validated at startup) and database connection
      shared/   logger and other cross-module helpers
      app.ts    builds the Express app (no port, no database: easy to test)
      server.ts starts it
    test/       Vitest and supertest
  web/          Next.js 15 (App Router), Tailwind 4, React Query
    src/app/    routes and layouts
packages/
  config/       shared tsconfig and ESLint rules
  contracts/    zod schemas used by api and web; shipped as TypeScript source
docs/           this folder
```

## Rules

- **`contracts` is the only code api and web share.** A request or response shape is defined
  once, as a zod schema, and both sides import it.
- **Workspace packages ship TypeScript source, not a build.** Next compiles them
  (`transpilePackages`); the API bundles them with esbuild.
- **`app.ts` never opens a port or a database connection.** `server.ts` does. Tests call
  `createApp()` directly.
- **Settings are read once**, in `config/env.ts`, and passed in. No `process.env` elsewhere.
- **Errors:** clients get a generic message and a request id. Details go to the log only.
- **Every tenant record carries `org_id`, taken from the session, never from the request.**
  See [../architecture/tenant-isolation.md](../architecture/tenant-isolation.md).

## Module shape (api)

Each product area is a folder under `apps/api/src/modules/<name>/` holding its model, service, routes and middleware. Built so far:

| Module | What it holds |
|---|---|
| `organizations` | The agency (the tenant itself, no `org_id`) |
| `users` | A person by mobile number; global, one person can join several agencies |
| `memberships` | Person + agency + role; tenant-scoped |
| `auth` | WhatsApp-code login, signup, choose-agency, sessions (httpOnly cookie), `authenticate`, `requirePermission` |
| `team` | Lists the people in the current agency |

Roles and the permission matrix live in `packages/contracts/src/roles.ts` and are enforced by the api.

## Tenant scoping (the rule everything rests on)

- `shared/tenant/plugin.ts` is a Mongoose plugin. Add it to every agency model: `schema.plugin(tenantPlugin)`.
- It adds a required, immutable `org_id` and forces every query, update, delete and aggregation to the current agency, **overriding any `org_id` the caller passes**. With no agency set, the query throws instead of running.
- `authenticate` sets the agency from the signed session (`runWithTenant`). It is never read from the request body, URL or headers.
- A deliberate cross-agency read (login looks up memberships before an agency is chosen) must say so: `.setOptions({ skipTenant: true })`.
- **Mongoose queries are lazy.** Inside a tenant scope, await them there. Use `withTenant(orgId, () => Model.find())`, not `runWithTenant(orgId, () => Model.find())`, or the query runs outside the scope and is refused.
- Not covered by the hooks, so do not use on tenant models: `estimatedDocumentCount`, `bulkWrite`, `collection.*`.
- Numbers (`IT-00042`) come from `nextCode()`, one atomic counter per agency.

## Limits of the current setup

- No transactions: a standalone MongoDB has none, so signup undoes itself by hand if a step fails. Move to a replica set before bookings and payments.
- Login rate limits are in memory (per process). Use a shared store before running several API instances.
