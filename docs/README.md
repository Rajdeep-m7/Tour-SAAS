# Tour SaaS: Documentation

Design and planning docs for a multi-agency itinerary and CRM product for travel agencies.

> Status: **pre-implementation.** The repo is a working skeleton (api and web run, tests pass);
> no product features are built yet. Planned work is in [planning/](planning/roadmap.md).

If two docs disagree, the table in [architecture/overview.md](architecture/overview.md) section 0
("Settled decisions") wins. Dated choices are listed in [decision-log.md](decision-log.md).

## Where to start

| You want to | Read |
|---|---|
| Run the project | [setup-development.md](setup-development.md) |
| Know how the code is laid out | [engineering/monorepo-layout.md](engineering/monorepo-layout.md), and why: [adr/0001-modular-monolith-layers-and-tiers.md](adr/0001-modular-monolith-layers-and-tiers.md) |
| Understand the product | [product/feature-requirements.md](product/feature-requirements.md), then [product/user-workflows.md](product/user-workflows.md) |
| Know what to build and in what order | [planning/build-plan.md](planning/build-plan.md) |

## Product (`product/`)

What we are building and for whom.

| Doc | What it answers |
|---|---|
| [Feature requirements](product/feature-requirements.md) | Every feature, marked existing or new, MVP or later |
| [Existing features](product/existing-features.md) | What the current single-company app does, module by module |
| [User workflows](product/user-workflows.md) | Screens, APIs, data, permissions and edge cases per workflow |
| [Subscription and pricing](product/subscription-and-pricing.md) | Free, Individual and Enterprise plans, account states, limits |
| [Quick create and ease of use](product/quick-create-and-ux.md) | The three-screen itinerary flow, pictures, voice create |
| [UI/UX plan](product/ui-ux-plan.md) | Screens, layouts, theming, onboarding checklist |
| [End-to-end flow (all screens, all roles)](product/saas-end-to-end-flow.html) | Every step and screen for platform admin, agency owner, staff and traveller, with mock-ups (open in a browser) |
| [Workflow flowcharts](product/workflow-flowcharts.html) | Diagrams of the main flows (open in a browser) |
| [Demo dashboard](product/demo-dashboard.html) | A clickable mock-up (open in a browser) |

## Architecture (`architecture/`)

How it is built.

| Doc | What it answers |
|---|---|
| [Overview](architecture/overview.md) | Settled decisions, tenancy model, hostnames, building blocks |
| [Database](architecture/database.md) | Collections, fields, indexes (MongoDB) |
| [API](architecture/api.md) | Endpoints, request and response shapes |
| [Tenant isolation](architecture/tenant-isolation.md) | How one agency can never see another's data |
| [Documents and sharing](architecture/documents-and-sharing.md) | Share links at `/p/{token}`, PDF saved by the browser |
| [Lead integrations](architecture/lead-integrations.md) | Facebook, Instagram and WhatsApp leads per agency |
| [Scaling](architecture/scaling.md) | What to do as agency count grows from 50 to 100 and beyond |

## Security (`security/`)

| Doc | What it answers |
|---|---|
| [Security audit](security/security-audit.md) | Findings in the old code, and the controls the new one needs |
| [Messaging protection](security/messaging-protection.md) | Keeping the WhatsApp number safe from spam and bans |

## Planning (`planning/`)

| Doc | What it answers |
|---|---|
| [Roadmap](planning/roadmap.md) | Phases and rough sizes |
| [Build plan](planning/build-plan.md) | Step-by-step checklist, in order |
| [Production launch checklist](planning/production-launch-checklist.md) | Testing, deployment and launch gates |

## Audit of the old code (`audit/`)

| Doc | What it answers |
|---|---|
| [Project audit](audit/project-audit.md) | Issues and SaaS-readiness of the old single-company app. Dated: some issues were fixed afterwards, so treat the "open" markers as historical |

## Specs and plans (`specs/`, `plans/`)

Per-feature design specs and implementation plans, named `YYYY-MM-DD-topic`. Example:
[document links design](specs/2026-12-09-document-links-design.md) and its
[plan](plans/2026-12-09-document-links.md).

## Writing docs here

- Plain language, short sentences, tables for comparisons.
- One topic per file; link instead of copying. Use relative links.
- File names are lower-case kebab-case. Put the file in the folder for its kind (above).
- A decision that changes the plan goes in [decision-log.md](decision-log.md), and in the
  overview's settled-decisions table if it affects several docs.
