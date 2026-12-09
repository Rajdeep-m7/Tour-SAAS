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

## Planned module shape (api)

Each product area becomes a folder under `apps/api/src/modules/<name>/`, for example
`itineraries` or `bookings`, holding its model, routes, service and tests. Add this when the
first module is built and record the final shape here.
