# Implementation Roadmap

> **Follow [build-plan.md](build-plan.md) for the order of work.** It launches first and adds the large features afterwards. This file keeps the file-by-file detail.

Two full-stack developers and part-time QA. Estimates, not commitments. `be/` = `backend/src/`, `fe/` = `frontend/src/`.

| Phase | Theme | Weeks | Cumulative (upper) |
|---|---|---|---|
| 0 | Stop the bleeding | 2–3 | 3 |
| 1 | Foundations | 3 | 6 |
| 2 | Multi-tenancy | 5 | 11 |
| 3 | Auth, signup, RBAC | 3 | 14 |
| 4 | Core agency product, quick create, pictures, voice | 11–14 | 28 |
| 5 | Shared senders, then own WhatsApp, leads, AI and MCP | 5–7 | 35 |
| 6 | Plans and Razorpay auto-pay | 4–5 | 40 |
| 7 | Super admin | 2–3 | 43 |
| 8 | Performance and launch | 2–4 | 47 |

Total about **37–47 weeks**.

**Suggested smaller first launch, about 32–39 weeks:** Free and Individual plans, quick create, ready itineraries, pictures, shared WhatsApp, PDF and share link, Razorpay. Afterwards: voice, own WhatsApp, inbox, campaigns, AI chatbot, MCP, Facebook leads. Do not sell those in the Individual plan until they exist.

---

## Phase 0: Stop the bleeding (do now)

- **Features:** close the holes in the current single-company system. Apply the same fixes to the Sky Asia repository if it is live.
- **Modify:** `be/controllers/auth.controller.ts` (code attempt and send limits); `be/routes/{role,whatsapp}.routes.ts` (permissions); `be/controllers/role.controller.ts` (no deleting on read); `be/controllers/user.controller.ts` (rank checks on password reset); `be/controllers/itinerary.controller.ts` (email and WhatsApp send from stored data only); `be/controllers/lead.controller.ts` (reject bad Meta signature, assign and show unassigned leads); `be/services/whatsappWebhookService.ts` (remove bypass); `be/controllers/whatsappWebhookController.ts` (assign leads, ignore repeated message IDs, keep media messages); `be/services/whatsappQueueService.ts` (skip opted-out numbers); `be/utils/jwt.ts`; `be/index.ts` (CORS, headers, limits); `fe/components/users/UserFormDrawer.tsx`; `fe/components/bookings/BookingDetailsModal.tsx`; `fe/Layout.tsx` (guard WhatsApp pages).
- **New:** `be/models/Counter.ts`, opt-out field.
- **Database:** seed counters from current maximums; merge the two "proposal sent" statuses; assign orphan leads.
- **Dependencies:** helmet, a rate limiter. Add `npm test` for the existing tests. Rotate secrets.
- **Testing:** role escalation, code guessing and unpermitted bulk send all fail.
- **Done when:** S4, S9, S10, S22–S26, S29 and B2–B6, B17, B18, B20 are verified fixed on staging.
- **Caution:** new permissions can lock staff out; review role matrices first. Add a WhatsApp permission to roles.

## Phase 1: Foundations
- One new git repository, tests, validation, error handling, logging, staging, CI, `.env.example`, deploy workflow with approval.
- New: `be/app/`, `be/core/{logger,validate}`, `be/migrations/`, CI, `docker-compose` for local MongoDB.
- Dependencies: zod, pino, vitest or the current test runner, supertest, Playwright. Remove dead code (B25).
- Testing: **golden price cases** (20–30 real itineraries with current totals).
- Done when CI blocks failing merges.

## Phase 2: Multi-tenancy
- Follow [tenant-isolation.md](../architecture/tenant-isolation.md). No second agency until its two-agency test passes.
- Organizations, memberships, tenant context and plugin; current company migrated to tenant 1.
- Modify every model and controller, including chat sessions, campaigns, message logs, MCP records, auto-assign, code generation and storage folders.
- Webhooks, background jobs, the bot and MCP must set tenant context themselves.
- Decided: no migration. The product starts on a new database and reuses Sky Asia and Destin Asia code only. See [../architecture/overview.md](../architecture/overview.md) section 10.
- Done when a two-agency test over every endpoint, webhook and job shows no leakage, and totals match before and after.

## Phase 3: Authentication, signup, RBAC
- WhatsApp code signup and login (remove password login), number change and recovery, invitations by WhatsApp, sessions, roles with data scope, onboarding shell. Remove the role string bypass.
- Dependencies: Agenda (MongoDB job queue), rate-limiter-flexible with MongoDB store, email service, your own login WhatsApp number with an approved authentication template (apply early).
- Done when a new agency can sign up and invite its team unaided.

## Phase 4: Core agency product
- **4a Pricing engine (2 weeks):** server-side port of the builder's calculations; warnings instead of fallback rates; golden cases match.
- **4b Customers and CRM (1–2):** customers, activity timeline, reminders.
- **4c Builder restructure (2–3):** split the 3,687-line page; autosave and version check.
- **4d Quotations, PDF, branding, sharing (2):** share page at `/p/{token}` with agency branding (React page today, server-rendered as the target), no Puppeteer; remove the client-HTML endpoints.
- **4f Picture library (1 week):** S3, place search, plan rule, admin upload.
- **4g Quick create and starter itineraries (2 weeks):** see [quick-create-and-ux.md](../product/quick-create-and-ux.md). Test with real agency staff.
- **4h Voice create (1–2):** after quick create works.
- **4e Bookings and payments (1–2):** transactions, void, refund, cancellation, GST invoice reviewed by a CA.
- Done when no company detail is hardcoded and a second test agency completes the whole journey.

## Phase 5: WhatsApp, leads, AI and MCP per agency
Much of this adapts existing code. See [lead-integrations.md](../architecture/lead-integrations.md). Agencies use your shared number unless their plan allows their own. **During Phase 1:** confirm the open questions with Meta and WAAgent, and start Meta app review for Facebook lead ads.

- **5-0 Shared senders (2 weeks):** shared WhatsApp number and email service, agency-named templates, monthly limits, opt-out, and the protections in [messaging-protection.md](../security/messaging-protection.md) (agency check, daily caps, pause switches). Start Meta business verification in Phase 1.
- **5a Connections (1–2 weeks):** provider interface with WAAgent and Meta Cloud API adapters (reuse `rebootCRM` WhatsApp module); encrypted per-agency keys; a webhook address per connection; template mapping; connection test; setup guides.
- **5b Inbox and sending (1–2):** reuse inbox and send code; scope by user; store messages as separate records; keep media.
- **5c Campaigns (1):** MongoDB-backed queue, consent and opt-out, per-agency limits.
- **5d AI and MCP (1):** per-agency switch, prompt from agency settings, usage cap; MCP tokens per agency and user.
- Done when two test agencies with different numbers cannot see each other's messages.

## Phase 6: Plans and Razorpay auto-pay (after the MVP: first launch sets plans by hand)
- Free, Individual, Enterprise; limits and feature switches; quarterly auto-pay, webhooks, retries, return to Free, GST invoices, admin overrides. See [subscription-and-pricing.md](../product/subscription-and-pricing.md). Apply for Razorpay verification during Phase 1.

## Phase 7: Super admin
- Agencies, plans, days and limits, integration health, usage, suspension, audit viewer; marketing site.

## Phase 8: Performance and launch
- Index review, search, code splitting, PDF and job worker in a separate process, monitoring, restore drill, load and penetration tests, legal pages.
- Closed beta with 5–10 agencies for 4 weeks before public signup.

## After launch
Monthly or yearly billing and coupons, "Connect with Meta" button as a Tech Provider, support tickets, board and calendar views, team reports, custom domains, vendor payables.

## Do not defer
Phase 0, tenant isolation, server-side documents, backups.
