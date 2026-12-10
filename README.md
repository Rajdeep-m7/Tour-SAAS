# Tour SaaS

pnpm workspace with Turborepo.

```
apps/
  api/        Express + Mongoose + zod + pino   (port 8100)
  web/        Next.js (App Router) + Tailwind   (port 3000)
packages/
  config/     shared tsconfig and eslint rules
  contracts/  zod schemas shared by api and web (shipped as TypeScript source)
docs/         product, architecture, security and launch planning
```

## Start

```bash
pnpm install
cp apps/api/.env.example apps/api/.env   # then edit
pnpm dev            # api and web together
pnpm dev:api        # api only
pnpm dev:web        # web only
```

## Checks

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm check          # all three
```

## Docs

Index: [docs/README.md](docs/README.md). Start with [docs/architecture/overview.md](docs/architecture/overview.md): section 0 lists the settled decisions and wins if another file disagrees. Build order is in [docs/planning/build-plan.md](docs/planning/build-plan.md).
