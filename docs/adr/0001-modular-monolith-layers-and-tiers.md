# ADR-0001: Modular monolith with layers, public contracts and enforced tiers

**Status:** Accepted (2026-12-09)

## Context

The API will grow module by module (itineraries, bookings, leads, and so on). Without rules,
modules couple sideways and form cycles, and untangling that later is expensive. We already run
this structure in another product (VastuKitchenCRM), so we reuse it rather than invent one.

## Decision

Each module is a folder under `apps/api/src/modules/<name>/` with four layers, a container and
a public contract:

```
<name>/
  domain/           entities, rules and ports (interfaces). No Mongoose, no Express.
  application/      use cases (one class each), services, and testing/ fakes.
  infrastructure/   Mongoose schemas and adapters that implement the ports; other outside services.
  interface/        controllers and routers (HTTP).
  <name>.container.ts   the only place that builds adapters and wires the module together
  <name>.public.ts      the only file another module may import
```

- **Dependencies point inward.** `interface` and `infrastructure` depend on `application` and
  `domain`; `domain` depends on nothing. A use case takes ports in its constructor and never names
  an adapter, so it is tested with in-memory fakes and no database.
- **Cross-module access is by public contract only.** A module is handed the contracts of the
  modules below it by the composition root (`src/container.ts`).
- **Modules have tiers.** A module may import only from a strictly lower tier; same-tier imports
  are forbidden. Tiers are listed in `apps/api/.dependency-cruiser.cjs` (`MODULE_TIERS`).
- **Shared code** lives in `src/shared/` (errors, http, logging, tenant). It sits below every module
  and must not import one.

Enforced by `pnpm lint`: ESLint (fast, in the editor) and dependency-cruiser (the authority:
resolves real paths, sees cycles, checks layers and tiers, and keeps Mongoose inside
`infrastructure/`).

## Current tiers

| Tier | Modules | Notes |
|---|---|---|
| 0 | `health`, `organizations` | No dependencies. `organizations` is the agency (tenant) itself |
| 1 | `identity` | People, memberships, login, sessions |
| 2 | `team`, `settings`, `customers` | Read identity and organizations through their public contracts |
| 3 | `leads` | A lead belongs to a customer and a team member |

## Consequences

- New modules slot in without touching existing ones; broken boundaries fail CI instead of rotting.
- More files per feature than a flat layout. That is the price of testable use cases and boundaries.
- A genuine same-tier dependency means one module is on the wrong tier and must be moved on purpose.
- A rule that never fires is worse than none: when changing `.dependency-cruiser.cjs`, add a
  deliberately bad import, confirm the rule catches it, then remove it.
