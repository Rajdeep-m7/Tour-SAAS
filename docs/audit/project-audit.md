# Project Audit

Audit date: 2026-12-08, of the code now in `backend/` and `frontend/` (copied from `skyAsiaCRM`). It replaces the audit of the earlier code, which is backed up in `D:\Office\tour-itenary-saas-old-backup`. Companion documents: [existing-features.md](../product/existing-features.md), [security-audit.md](../security/security-audit.md).

## 0. Read this first

This code carries Sky Asia domains (`backend/src/index.ts`), so it is probably what runs live for Sky Asia. If it is, these problems affect that live system **today**:

1. The WhatsApp login code can be guessed: unlimited attempts on a 6-digit code.
2. Any logged-in user can grant themselves full permissions.
3. Any logged-in user can send bulk WhatsApp messages to any number and list every lead's phone and email.
4. Opening the role list deletes every custom role.

Fix these first (Phase 0 in [roadmap.md](../planning/roadmap.md)), in the Sky Asia repository as well as here.

## 1. Method and limits

- Read: backend routes, middleware, and the auth, user, role, lead, itinerary, booking, payment, WhatsApp, inbox and MCP code; background services.
- Compared with the earlier audit: master data controllers (mostly unchanged) and most frontend screens (many changes are in the screens; only the areas behind each finding were checked).
- **Not read line by line:** the bulk WhatsApp, inbox and campaign screens, large parts of the itinerary builder and AI prompt.
- **Not done:** nothing was installed, built or run. Existing tests were not run. No server, database or Meta account was accessed.
- Production settings and data volumes are unknown.

## 2. Stack and size

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite 8, Tailwind 4, React Router 7, axios, react-quilljs, DOMPurify, installable web app (PWA) |
| Backend | Node, Express 5, TypeScript, Mongoose 9 |
| Database | MongoDB, 21 collections |
| Services | Cloudinary, SMTP, Meta Lead Ads, **WhatsApp Cloud API**, **OpenAI or Gemini**, Puppeteer |
| Outside access | **MCP endpoint** (`/mcp`) for Claude, ChatGPT and Gemini |
| Tests | 5 backend test files (MCP, OAuth, Meta leads, package search). No `test` script. None for the frontend |
| Deploy files | None in this copy, and no `.env.example` |

About 43,000 lines (backend 13,000, frontend 30,000).

## 3. Architecture

**Frontend.** All routes in `Layout.tsx`. `ModuleAccessGuard` protects most pages, but not `/inbox`, `/bulk-whatsapp` or `/campaigns`. Local `useState` only, no data cache, no 401 handling. The itinerary builder is one 3,687-line page that also holds the pricing engine; the bulk WhatsApp page is about 1,800 lines.

**Backend.** `routes → controllers → models`, with services for WhatsApp, AI, PDF and auto-assignment. No validation layer, central error handler, structured logging, security headers or general rate limiting.

**Background work runs inside the web process:** campaign send queue (held in memory), AI follow-up timer, AI PDF cleanup. A second server instance would duplicate or lose this work.

## 4. Database

| Group | Collections |
|---|---|
| People | users, roles, otps |
| Sales | leads, itineraries, bookings, paymentinvoices, agents |
| Masters | destinations, hotels, hotelcategories, vehicles, vehiclerouteprices, packagetemplates, dayplantemplates |
| WhatsApp | chatsessions, whatsappmessagelogs, campaigns |
| System | autoassignstates, mcpoauthrecords, ratelimits (unused) |

Blocks to multi-tenancy:

- **No tenant field anywhere.**
- Global unique values: master names, agent company name, business codes, role name, and **`chatsessions.userPhone`** (two agencies could not both chat with the same person).
- One global round-robin pointer, one WhatsApp number, one AI prompt, one MCP key.
- No customer collection. No quotation versions.

Two brands (Sky Asia and Destin Asia) already share this code and database, told apart only by lead source and Page ID. That is labelling, **not** separation: staff of one can see the other's data.

## 5. Authentication and authorization

Password or WhatsApp code login, then a 7-day JWT in an httpOnly cookie. Most routes check a module permission matrix; role strings `REBOOT_AI`, `ADMINISTRATOR` and `SUPER_ADMIN` bypass it. Role routes and most WhatsApp routes check login only. No signup, password reset, invitations or session revocation.

## 6. Defects

| ID | Severity | Status | Defect | Where |
|---|---|---|---|---|
| B1 | – | Fixed | Builder could load another customer's itinerary | |
| B2 | Critical | Open | `GET /api/roles` re-seeds and **deletes every custom role** | `role.controller.ts` |
| B3 | High | Open | Saving one user rewrites the shared role's permissions | `UserFormDrawer.tsx:199` |
| B4 | High | Open | Itinerary, booking and receipt numbers are `count + 1`: they collide after deletes or parallel saves | three controllers |
| B5 | Medium | Partly | Two statuses mean "proposal sent". Saving or sending by WhatsApp sets `PROPOSAL_SENT & FOLLOW_UP`, but the stats count only `PROPOSAL_SENT` | `lead.controller.ts` stats |
| B6 | High | Open | Booking details calls `/api/payment-invoices`, which does not exist | `BookingDetailsModal.tsx:30` |
| B7 | High | Open | Markup and price overrides are not restored when an itinerary is reopened | builder |
| B8 | High | Open | With no matching rate card, pricing silently uses fallback amounts (₹1500/800/600/400) | builder, near line 1530 |
| B9 | High | Open | Payments are not atomic: overpayment allowed, double booking possible, update can overwrite paid amounts | booking and billing controllers |
| B10 | – | Fixed | Lead table now receives the latest itinerary | |
| B11 | Medium | Open | Lead code generator loads every code and sorts as text; duplicates past 9999 | `generateCustomId.ts` |
| B12 | Medium | Open | Bulk-imported leads are unassigned | `lead.controller.ts` |
| B13 | Medium | Open | Tax invoice labels fixed at 2.5%, state defaults to West Bengal. Check requirements with a CA | `TaxInvoiceModal.tsx` |
| B14 | Low | Open | `npm start` builds, then runs the TypeScript source | `package.json` |
| B15 | – | Fixed | Request size limit raised to 5 MB | |
| B16 | Low | Partly | Pending-dues list still includes cancelled bookings | `dashboard.controller.ts` |
| B17 | High | New | Unassigned leads (**all WhatsApp leads** and imports) are visible only to `super_admin` and `reboot_ai`. Administrators see only leads assigned to them | `getLeads` |
| B18 | High | New | Photos, documents and locations a customer sends on WhatsApp are discarded and never appear in the inbox | `whatsappWebhookController.ts` |
| B19 | Medium | New | The automatic follow-up practically never runs: it depends on a timestamp set only by a staff reply, which also switches the bot off | `inactivityFollowup.service.ts` |
| B20 | Medium | New | No check on message or lead IDs, so a repeated Meta delivery gives duplicate replies or leads | both webhooks |
| B21 | Medium | New | WhatsApp lead codes use the last 4 digits of the clock; a collision loses the lead | webhook |
| B22 | Medium | New | Will slow as data grows: inbox loads every lead per request; each chat is one ever-growing record; campaign progress is rewritten per message | inbox, queue |
| B23 | Medium | New | With no working AI key the bot cannot reply, and a follow-up would send the chat history back to the customer | `aiChatService.ts` |
| B24 | Low | New | "STOP" marks the lead lost even if booked | webhook |
| B25 | Low | New | Dead or duplicate code: `leadBookingService.ts`, `RateLimit` model, two WhatsApp services, `lib/db.ts` | |

## 7. Single-agency hardcoding

"Sky Asia" appears in 43 files. Everything below must become per-agency settings:

- Name, logo, contacts and policies in proposal, email, copy text, page titles, login and the installable-app manifest.
- GSTIN and bank details in the tax invoice.
- AI bot prompt, welcome text, follow-up prompt and button header.
- WhatsApp number and token, template names, fallback brochure link, default display number.
- Facebook Page IDs and tokens (two brands in server settings, one Page ID written into code), brand-specific website lead addresses.
- Cloudinary folder `touritinerarySkyAsia`, email sender name, CORS domains, MCP server name and consent page.
- Staff names filtered out in the inbox code; a fixed destination list used when AI is unavailable.

**Update 2026-12-09:** the code is entirely yours (Sky Asia and Destin Asia are your own projects), so there is no resale-rights issue. It carries a client's branding and runs their business. Their data, chats and credentials must never reach another agency.

## 8. Readiness score: 26 / 100

| Area | Weight | Score | Reason |
|---|---|---|---|
| Domain features | 20 | 75 | Lead to receipt, plus WhatsApp, AI bot and MCP |
| Multi-tenancy | 20 | 0 | None |
| Security | 15 | 25 | Main business routes now protected; serious holes remain |
| Data integrity | 10 | 30 | Numbering, status, payment and lead-visibility defects |
| Subscription management | 10 | 0 | None |
| Testing | 10 | 10 | A few backend tests |
| DevOps | 5 | 10 | No deploy setup in this copy |
| UI/UX | 5 | 60 | Better on mobile than before; very large screens |
| Platform administration | 5 | 0 | None |

A judgment for ranking work, not a measurement.

## 9. Summary

**Assessment.** A richer single-company CRM than the earlier code, with its biggest hole (open booking and billing APIs) closed. The new WhatsApp and AI parts add real value and also the most multi-tenant work, because every one of them assumes a single company.

**Keep:** data models, rate and season logic (move server-side), permission matrix, lead pipeline, WhatsApp sending, inbox, signature check, MCP sign-in flow.

**Missing for SaaS:** tenancy, signup, invitations, password recovery, customers, quotation versions, public share and approval, agency branding, per-agency integrations, plans, platform admin, audit log, durable job queue, backups, monitoring.

**Recommended architecture:** modular monolith, one MongoDB database, `org_id` on every tenant document, no Redis for now. See [overview.md](../architecture/overview.md).

**Complexity: high.** About **30 to 38 weeks** to first launch with WhatsApp included, excluding online payment, for two full-stack developers and part-time QA. About 26 to 32 weeks if WhatsApp, AI and MCP stay switched off for new agencies at launch.

**Biggest technical risks**

1. One missed `org_id` filter, or a webhook routed to the wrong agency, leaks customers and chats.
2. WhatsApp: number bans from bulk or unwanted messages, and Meta approval delays.
3. Moving pricing server-side changes quoted prices.
4. AI replies sent to customers without review, and AI cost per agency.
5. Rewriting very large screens with almost no tests.

**Biggest business risks**

1. A breach of the current system before SaaS launches.
2. Ownership of the code and of Sky Asia's data.
3. The product is shaped around one company and region.
4. WhatsApp and AI running costs: decide who pays.
