# UI/UX Plan

Clickable design demo (website, agency app, SaaS admin): [demo-dashboard.html](demo-dashboard.html).

## 1. Current UI review

Based on code; screens were not viewed running. The current code already has a mobile bottom bar, an installable app, and WhatsApp inbox, bulk send and campaign screens; check the items below against the running app before fixing them.

**Keep**
- Deep green identity (`#04392E`, `#064E3B`, `#0D5C4A`) as the default product theme.
- Header + icon sidebar shell, drawers for forms, modals for detail, toast messages, react-icons set, Tailwind.
- Lead filters and status sub-navigation; the category price-card layout.

**Fix**

| Problem | Change |
|---|---|
| Sidebar expands only on hover, so it does not work on touch | Click or pin to expand; bottom bar or drawer on phones |
| Fixed `h-screen w-screen` shell | Natural page scroll on small screens |
| Hand-written sizes for 2xl, 3xl, 2k, 4k on most elements | Fluid scale with a few breakpoints; fixes huge class strings |
| `sm` breakpoint redefined to 280 px | Standard breakpoints, audit layouts after |
| Very small text (9 to 11 px) | 12 px minimum, 14 px body |
| Mix of `alert`, `window.confirm`, toasts | One confirm dialog and toast pattern |
| Login uses indigo/blue, app uses green | One theme |
| Repeated tables, filters, headers per module | Shared components |
| WhatsApp pages have no permission guard | Guard them and hide menu items without permission |
| Bulk send page is about 1,800 lines | Split into audience, message, review and send steps |
| Very long single-page builder | Stepped layout with sticky price summary |
| Reports permission with no page; "Coming Soon" masters route | Build or remove |
| No empty, error or skeleton states standard | Define them |
| Accessibility not designed | Labels, focus order, dialog focus trap, contrast, keyboard drag alternative |

**Component base:** extract your own primitives (Button, Input, Select, DataTable, Drawer, Modal, Badge, EmptyState, Pagination) and use an accessible headless library for dialogs and menus. Add TanStack Query (server data), react-hook-form + zod (forms), dnd-kit (drag), lazy-loaded routes.

**Theming:** colours as CSS variables. The app keeps the product theme; agency colours apply to PDFs, emails and public share pages. Check contrast automatically.

Quick create, pictures, voice and ease-of-use rules: [quick-create-and-ux.md](quick-create-and-ux.md). The detailed builder below is the "More options" view, not the first thing users see.

## 2. Navigation

```
Dashboard
Messages     Inbox · Campaigns
Sales        Leads · Customers · Itineraries · Quotations
Operations   Bookings · Tour calendar
Finance      Payments · Invoices
Catalogue    Destinations · Hotels · Hotel categories · Vehicles & routes · Activities · Suppliers · Templates
Partners     B2B partners
Team
Settings     Agency · Branding · Documents · Integrations (WhatsApp, Facebook) · AI assistant · API access · My plan
```

Header: global search, quick add, follow-up bell, help, organization switcher, profile. "Masters" becomes "Catalogue"; today's "Billing" becomes "Finance" so it is not confused with the subscription page.

## 3. Screens

### Public marketing site (separate, indexable)
Home, features, demo video, start-free button, templates gallery, contact, help, privacy, terms, refund policy. The current `noindex` stays on the app only.

### Registration and login
Mobile number, code entry with resend timer, sign-up details, accept invitation, choose organization. Settings → Messaging shows shared or own sender, usage against the limit, and an upgrade request button.

### Setup checklist (no wizard)
There is no wizard before the first itinerary ([quick-create-and-ux.md](quick-create-and-ux.md)). Six items (profile, branding, GST and bank, destinations, rates, team) sit in a dashboard checklist, each asked when first needed, with a sample itinerary so value shows within minutes.

### Agency dashboard
Row 1: new leads, pending quotes, bookings, collected, due. Row 2: today's follow-ups and departures. Row 3: trend chart and recent activity. Date range filter. Widgets depend on role.

### Itinerary builder

```
┌ Title · customer · status · "Saved 2 s ago"        [Preview] [Create quotation] ┐
│ Sections on one page (jump links, not a wizard): Days → Pricing → Preview       │
├───────────────┬──────────────────────────────────┬──────────────────────────────┤
│ Day list      │ Selected day                     │ Price summary (sticky)       │
│ ⠿ Day 1       │ title, text, stay, hotels        │ per category, margin         │
│ ⠿ Day 2       │ routes, activities, meals        │ warnings: missing rates      │
│ + Add day     │ add from library                 │                              │
└───────────────┴──────────────────────────────────┴──────────────────────────────┘
```

Phone: one column, price summary as a bottom sheet. Autosave, undo for deletes, unsaved warning, conflict message, "why this price" breakdown.

### CRM
Lead table (existing) plus board view, follow-up inbox (overdue, today, upcoming), lead detail with timeline and one-tap call or WhatsApp, customer profile with history. Mobile first: executives work from phones.

### Booking dashboard
Table and calendar, filters by departure and payment state, detail tabs: Overview, Travellers, Payments, Documents, Activity.

### My plan (agency)
Plan name, status, start and end date, days left, usage meters, features included, Upgrade with Razorpay, invoices, cancel.

### Team
Members, pending invites, seat usage, role matrix editor that clearly says a change affects everyone with that role (fixes the current surprise), per-member activity.

### Agency settings
Profile, branding with live PDF preview, document defaults, tax and bank, lead capture (form snippet, Meta), notifications, data export, delete account.

### Public share page
Agency logo and colours, cover, day cards, hotels, price options, inclusions, terms, Accept / Request changes, call and WhatsApp, PDF download. Fast on mobile data. Optional "Powered by" on Free.

### Super admin
Separate app area: overview (agencies, Free, paid, payment failing, expiring), agencies table and detail with a subscription panel (plan, days, limits, history), plans, renewal requests, tickets, audit log, settings. Visually distinct to avoid mistakes, with an impersonation banner.

## 4. Priorities

1. Shell and navigation that work on mobile.
2. Shared components, branding variables.
3. Builder split and autosave.
4. Share page.
5. Onboarding.
6. Plan and settings screens.
7. Boards, calendar, reports.
