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
  `createApp({ otpSender })` directly, passing fakes for outside services.
- **Settings are read once**, in `config/env.ts`, and passed in. No `process.env` elsewhere.
- **Errors:** clients get a generic message and a request id. Details go to the log only.
- **Every tenant record carries `org_id`, taken from the session, never from the request.**
  See [../architecture/tenant-isolation.md](../architecture/tenant-isolation.md).

## Module shape (api)

Each product area is a layered module. The reasoning and the rules are in [../adr/0001-modular-monolith-layers-and-tiers.md](../adr/0001-modular-monolith-layers-and-tiers.md).

```
apps/api/src/
  app.ts  server.ts          create the app / listen
  container.ts  routes.ts    composition root: build every module, mount every router
  config/                    env (validated at startup), database connection
  shared/                    errors, http (middleware), logging, tenant plugin
  modules/<name>/
    domain/  application/  infrastructure/  interface/
    <name>.container.ts      wiring
    <name>.public.ts         the only file other modules may import
```

Built so far:

| Module | Tier | What it holds |
|---|---|---|
| `health` | 0 | `/api/health` |
| `organizations` | 0 | The agency (the tenant itself, no `org_id`) |
| `identity` | 1 | People by mobile number, memberships, WhatsApp-code login, signup, sessions, `authenticate` |
| `team` | 2 | Lists the people in the current agency |
| `customers` | 2 | Customers, one per phone number in an agency; search; find-or-create for other modules |
| `leads` | 3 | Enquiries: status pipeline, follow-ups, notes timeline, assignment; sales see only their own |
| `catalogue` | 4 | Destinations, hotels with room prices, vehicles, routes priced per vehicle, activities |
| `itineraries` | 4 | Trips with days, hotel price options and a server-side price calculator; plan limit enforced |
| `settings` | 2 | Agency profile (contact, branding, tax and bank, default terms) and `My plan` |

Roles and the permission matrix live in `packages/contracts/src/roles.ts` and are enforced by the api.

### Adding a module

1. Create `modules/<name>/` with the four layer folders.
2. Put the module in a tier in `apps/api/.dependency-cruiser.cjs` (`MODULE_TIERS`), on purpose.
3. Write entities and **ports** in `domain/`; use cases in `application/usecases/` (constructor takes ports); in-memory fakes in `application/testing/`.
4. Mongoose schemas and adapters in `infrastructure/`. Agency data: `schema.plugin(tenantPlugin)`.
5. Controller and router in `interface/`. Validate bodies with a zod schema from `@toursaas/contracts` via `parse()`; guard routes with `requirePermission`.
6. `<name>.public.ts` (keep it small) and `<name>.container.ts`.
7. Register the container in `src/container.ts` and the router in `src/routes.ts`.
8. Test use cases with fakes (`*.test.ts` next to the code) and the HTTP surface in `apps/api/test/`.
9. Run `pnpm lint`. If you add a rule, prove it fires (see the ADR).

## Tenant scoping (the rule everything rests on)

- `shared/tenant/plugin.ts` is a Mongoose plugin. Add it to every agency model: `schema.plugin(tenantPlugin)`.
- It adds a required, immutable `org_id` and forces every query, update, delete and aggregation to the current agency, **overriding any `org_id` the caller passes**. With no agency set, the query throws instead of running.
- `authenticate` (shared/http) sets the agency from the signed session (`runWithTenant`). It is never read from the request body, URL or headers.
- A deliberate cross-agency read (login looks up memberships before an agency is chosen) must say so: `.setOptions({ skipTenant: true })`.
- **Mongoose queries are lazy.** Inside a tenant scope, await them there. Use `withTenant(orgId, () => Model.find())` (in an adapter), not `runWithTenant(orgId, () => Model.find())`, or the query runs outside the scope and is refused.
- Not covered by the hooks, so do not use on tenant models: `estimatedDocumentCount`, `bulkWrite`, `collection.*`.
- Numbers (`IT-00042`) come from `nextCode()`, one atomic counter per agency.

## Limits of the current setup

- No transactions: a standalone MongoDB has none, so signup undoes itself by hand if a step fails. Move to a replica set before bookings and payments.
- Login rate limits are in memory (per process). Use a shared store before running several API instances.
