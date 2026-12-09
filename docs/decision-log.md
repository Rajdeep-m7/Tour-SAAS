# Decision log

Newest first. Each entry says what was decided, and what it replaced.

| Date | Decision | Replaced | Detail |
|---|---|---|---|
| 2026-12-09 | API follows the VastuKitchenCRM structure: modules with domain / application / infrastructure / interface layers, a container and a public contract each, module tiers enforced by dependency-cruiser | Flat folders (auth, team) | [adr/0001-modular-monolith-layers-and-tiers.md](adr/0001-modular-monolith-layers-and-tiers.md) |
| 2026-12-09 | Phase 1 built: tenant plugin, organizations/users/memberships, WhatsApp-code login (console sender in dev), roles, team list. 31 tests against a real MongoDB | n/a | [engineering/monorepo-layout.md](engineering/monorepo-layout.md) |
| 2026-12-09 | Product name is **Reboot Tour** for now (will change) | Unnamed | [architecture/overview.md](architecture/overview.md) |
| 2026-12-09 | Prices: Free ₹0, Individual ₹500 per month, Enterprise custom | Free, Agency (quarterly), Enterprise | [product/subscription-and-pricing.md](product/subscription-and-pricing.md) |
| 2026-12-09 | First launch is an MVP with no Razorpay. Payment is collected by you; plan and dates are set by hand. Razorpay is added later | Razorpay quarterly auto-pay in the first launch | [product/subscription-and-pricing.md](product/subscription-and-pricing.md) |
| 2026-12-09 | Agencies start on your shared WhatsApp number (you pay, included in the plan). They can add their own number via WAAgent; then they pay | Not decided | [product/subscription-and-pricing.md](product/subscription-and-pricing.md) |
| 2026-12-09 | New empty database, no data migration. Sky Asia and Destin Asia code is reused (all of it is your own code, so no resale-rights issue) | Migrating the existing agency to tenant 1 | [architecture/overview.md](architecture/overview.md) |
| 2026-12-09 | No fixed GST labels or rates; each agency sets its own tax details | Fixed 2.5% labels, West Bengal default | [architecture/database.md](architecture/database.md) |
| 2026-12-09 | Build a new codebase as a pnpm monorepo (`apps/api`, `apps/web`, shared `packages/`) with Turborepo, modelled on Driverzone. Old code is a reference for domain rules only | Continuing to fix the old `backend/` and `frontend/` | [engineering/monorepo-layout.md](engineering/monorepo-layout.md) |
| 2026-12-09 | Web app is Next.js (App Router), so share pages can be server-rendered for WhatsApp link previews | Vite single-page app | [architecture/documents-and-sharing.md](architecture/documents-and-sharing.md) |
| 2026-12-09 | Plans are Free, Agency and Enterprise. No separate trial: Free is the trial; admins can grant temporary Agency days | A "Standard" plan with a trial | [product/subscription-and-pricing.md](product/subscription-and-pricing.md) |
| 2026-12-09 | No onboarding wizard. A dashboard setup checklist, each item asked when first needed | Six-step wizard before first use | [product/quick-create-and-ux.md](product/quick-create-and-ux.md) |
| 2026-12-09 | Documents are web pages at `/p/{token}`; the browser saves the PDF. No Puppeteer | Server-built PDF files | [architecture/documents-and-sharing.md](architecture/documents-and-sharing.md) |
| 2026-12-09 | One shared database with `org_id` on every tenant record | Database per tenant | [architecture/overview.md](architecture/overview.md) |
