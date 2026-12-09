# SaaS Architecture

## 0. Settled decisions (if another file disagrees, this table wins)

| Topic | Decision | Source |
|---|---|---|
| Plans | Free, Individual (₹500/month) and Enterprise (custom). There is no separate trial: Free is the trial, and the admin can grant temporary Individual days | [subscription-and-pricing.md](../product/subscription-and-pricing.md) |
| Onboarding | No wizard before the first itinerary. A dashboard setup checklist, each item asked when first needed | [quick-create-and-ux.md](../product/quick-create-and-ux.md) |
| Creating an itinerary | Three screens: trip, pick, finish | [quick-create-and-ux.md](../product/quick-create-and-ux.md) |
| Sharing documents | A web page at `/p/{token}`, PDF saved by the browser, no Puppeteer. Served by the React app today; server-rendered is the target so link previews work | [documents-and-sharing.md](documents-and-sharing.md) |
| Product name | **Reboot Tour** for now; will change later, so keep the name in one config place, not in code or copy | [decision-log.md](../decision-log.md) |
| Starting point | New code, new empty database. Sky Asia and Destin Asia code is reused; their data is not migrated | section 10 |
| Prices | Free ₹0; Individual ₹500 per month; Enterprise custom | [subscription-and-pricing.md](../product/subscription-and-pricing.md) |
| WhatsApp | Agencies start on your shared number (you pay, included in the plan, send-only). They may connect their own number through WAAgent for the full inbox and chatbot; then the agency pays | [subscription-and-pricing.md](../product/subscription-and-pricing.md) section 3a |
| First launch | MVP **without Razorpay**: you collect payment yourself and set plan and dates by hand. Razorpay comes later | [subscription-and-pricing.md](../product/subscription-and-pricing.md) section 7 |
| GST and invoices | No fixed labels or rates. The agency sets its own GSTIN, state, rate and invoice prefix in settings | [../architecture/database.md](database.md) |
| Tenancy | One database, `org_id` on every tenant record | section 1 below |

## 1. Tenancy options

| Criterion | Shared DB + `org_id` | Database per tenant | Hybrid |
|---|---|---|---|
| Isolation | Logical, depends on enforcement | Strong | Mixed |
| Cost at hundreds of small agencies | Low | High (indexes, connections, operations) | Medium |
| Migrations | Run once | Run per tenant | Both |
| Super-admin analytics | Simple | Needs fan-out | Medium |
| Restore one tenant | Needs tooling | Simple | Mixed |
| Change to this codebase | Moderate | Large: every static model import must become per-connection | Largest |
| Noisy neighbour | Possible | Limited | Controlled |

## 2. Recommendation: shared database with `org_id`, ready for hybrid

Why, for this project:

- Controllers import global Mongoose models directly. Adding a scoping plugin changes far less than connection-per-tenant.
- Target customers are small agencies, so per-tenant cost matters.
- Data per tenant is small.
- One team, no operations staff.

Keep the door open: store `organizations.db_cluster` (default `shared`), never join across orgs, and route data access through one place. A large or contract-bound agency can later be moved to its own database.

Stay on MongoDB. The itinerary and rate documents are naturally nested; a database change adds months and no user value. Use transactions (replica set required) for bookings, payments, counters and onboarding.

## 3. Tenant isolation

```mermaid
flowchart LR
  R[Request] --> A[Authenticate session]
  A --> M[Load membership and org]
  M --> C[Store org_id, user, permissions in request context]
  C --> G[Entitlement and permission guards]
  G --> V[Validate input]
  V --> S[Service]
  S --> P[Tenant plugin adds org_id to every query]
  P --> DB[(MongoDB)]
```

Full rules and tests: [tenant-isolation.md](tenant-isolation.md).

Layers of defence:

1. `org_id` only from the session.
2. Request context held with Node `AsyncLocalStorage`.
3. Mongoose plugin on every tenant model: filters `find*`, `update*`, `delete*`, `count*`, `distinct`; prepends a `$match` to aggregates; stamps new documents; **throws if context is missing**.
4. Restrictions: no raw `db.collection()` access in modules (lint rule); `$lookup` must include `org_id`.
5. Reference checks: every incoming ID must exist in the same org.
6. Compound indexes start with `org_id`.
7. Storage keys, cache keys, queue jobs and logs carry `org_id`. Jobs restore tenant context before running.
8. An automated two-tenant test hits every endpoint with the other tenant's IDs.

Note: `findById` and populate also need the filter. Test populate explicitly, since a stored cross-org reference would otherwise resolve.

## 4. Identity model

- `users`: one per mobile number, global. Login is by WhatsApp one-time code only; no passwords. Email is optional contact information.
- `memberships`: user ↔ organization with role and status. A user may belong to several agencies and switch.
- `platform_admins`: separate flag and separate login surface with a second factor (authenticator app) after the code. No role strings that bypass tenant checks.

## 5. Target system

```mermaid
flowchart TB
  subgraph Clients
    W[Marketing site]
    APP[Agency app]
    ADM[Super admin app]
    SH[Public share page]
  end
  N[Reverse proxy / CDN]
  subgraph Backend
    API[Express API - modular monolith]
    WK[Worker: messages, email, schedules]
  end
  DB[(MongoDB replica set)]
  FS[(Object storage)]
  EXT[Email provider, Meta]
  W --> N
  APP --> N
  ADM --> N
  SH --> N
  N --> API
  API --> DB
  WK --> DB
  WK --> FS
  API --> FS
  API <--> EXT
  WK --> EXT
```

Hostnames: `www.` marketing, `app.` application, `admin.` platform, `app./p/{token}` share pages (custom domains later).

No microservices. One API codebase plus one worker process from the same code.

**No Redis for now.** MongoDB covers what it would have done:

| Need | Without Redis |
|---|---|
| Background jobs and schedules | A MongoDB-backed job library such as Agenda; the worker picks jobs from the database |
| Rate limits | A limiter with a MongoDB store, such as rate-limiter-flexible |
| Cache | Small in-memory cache with a short expiry (about 60 seconds) |
| Sessions | Already stored in MongoDB |

Keep job and limit code behind one interface so Redis can be added later if the database gets busy.

## 6. Backend structure

```
backend/src/
  app/            server setup, env validation, error handler
  core/           tenant context, tenant plugin, auth, rbac, entitlements, audit, logger, money
  modules/
    auth, organizations, team, customers, leads, itineraries, pricing,
    quotations, bookings, payments, catalog (destinations, hotels, vehicles,
    activities, templates), documents, notifications, uploads,
    subscriptions, analytics, platform, support
      *.routes  *.controller  *.service  *.schema  *.model
  jobs/           whatsapp, email, reminders, plan expiry, usage
  migrations/
```

Move existing files in gradually, one module per change, with tests first.

## 7. Key design decisions

| Topic | Decision |
|---|---|
| Pricing | Server engine is the only authority; ported from the builder with golden-case tests; returns warnings instead of silent fallback rates |
| Money | Integer paise in quotations, bookings and payments, fields suffixed `_paise`; master rate cards stay in rupees and convert in the pricing engine |
| Quotations | Immutable snapshot of itinerary, prices, terms and branding; edits create a new version |
| Numbering | `counters` collection with atomic increment per org, type and financial year |
| Documents | Web pages shared by link (React page today, server-rendered as the target); the browser saves the PDF; no Puppeteer ([documents-and-sharing.md](documents-and-sharing.md)) |
| Email | Server templates; recipient taken from the record; platform sending domain with agency name and reply-to |
| Delete | Soft delete for business records; financial records are voided, never deleted |
| Time | Stored UTC; day boundaries computed in the org timezone (current code uses server time) |
| API | `/api/v1`, cursor or page pagination, one error shape |
| Config | Validated at boot; no secret fallbacks |

## 8. Entitlements and limits

`plans` define default days, features and limits. `subscriptions` hold each agency's plan, start and end dates and admin overrides. A resolver produces the org's entitlements (cached, invalidated on change). Middleware `requireFeature('x')` and a service call `consume('itineraries_per_month')` enforce them. The UI reads the same object only to show or hide.

## 9. Public and inbound traffic

Tenant is resolved from an unguessable key, never from user input naming an org:

- Website leads: `/public/forms/{form_key}/leads`.
- Facebook lead ads: one platform webhook; map `page_id` → org.
- WhatsApp: a separate unguessable webhook address per agency connection, verified with that agency's secret (see [lead-integrations.md](lead-integrations.md)).
- Share page: token hash → quotation → org.
- MCP: token → agency and user. Replaces today's single shared key.

## 9a. Messaging, AI and MCP

The current code has these for one company. To share it:

| Part | Change |
|---|---|
| Credentials | WhatsApp, Facebook and AI settings move from server variables to encrypted per-agency records |
| Provider | One WhatsApp interface with two adapters, Meta Cloud API and WAAgent, each declaring what it supports; agencies on higher plans bring their own account |
| Incoming | Save the event, answer Meta at once, process in the worker with tenant context; unique message ID |
| Chats | One conversation per (agency, phone); messages as separate records |
| Campaigns | Durable MongoDB job queue, per-agency limits, consent and opt-out check |
| AI | Per-agency switch, prompt from agency settings and active packages, monthly cap, no price or booking confirmation |
| Platform numbers | One only for login codes, one send-only shared number for agencies without their own |
| Sender choice | Free: shared. Paid: the agency picks shared or own, separately for WhatsApp and email; one send service applies the plan limit to shared sends |

## 9b. Login by WhatsApp code

- 6 digits, stored hashed, expires in 5 minutes, single use, 5 attempts, resend after 60 seconds, limits per phone and per IP, same reply whether or not the account exists.
- Long sessions on a remembered device (30 days, revocable) so users need few codes.
- If WhatsApp or your provider is down, nobody new can log in. Configure a second provider for the login number and alert on delivery failures.
- Changing a number: the user confirms codes on old and new numbers. Lost number: an owner changes a staff member's number; a lost owner number is recovered by your support after identity checks, with a delay and a log entry.

## 10. Starting from the existing code, no data migration

**Decided 2026-12-09:** the product starts on a **new, empty database**. Sky Asia and Destin Asia are your own projects, so their code is reused freely to move faster, but their data is **not** migrated. Those agencies keep running on their current systems, and can join later as ordinary agencies by signing up or by CSV import.

What this means:
- No tenant-1 migration, no counter seeding, no cutover window, no rollback plan for old data.
- Domain code (pricing rules, permission matrix, lead pipeline, catalogue logic) is ported into the new modules; see [../engineering/monorepo-layout.md](../engineering/monorepo-layout.md).
- Hardcoded branding, GSTIN and bank details are never copied; they become per-agency settings.
- Test pricing against real itineraries from the old system as fixtures, so quoted totals do not change by accident.

## 11. Scaling path

Sizing, bottlenecks and load test for 50–100 agencies: [scaling.md](scaling.md). The background worker is separate from the start.

Single VM with managed MongoDB at launch → separate worker host → two API instances behind a load balancer (sessions and limits already external, no local disk state) → read replicas and dedicated databases for large tenants.
