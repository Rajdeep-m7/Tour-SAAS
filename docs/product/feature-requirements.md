# SaaS Feature Requirements

**State:** ✅ exists · 🟡 partial · ❌ new. **Release:** MVP (first launch) · V1.1 (first quarter after) · Later.

## A. Super admin

| Feature | State | Release | Acceptance notes |
|---|---|---|---|
| Agency list, search, detail | ❌ | MVP | Status, plan, usage, last activity |
| Total registered agencies | ❌ | MVP | By signup date and status |
| Active / inactive agencies | ❌ | MVP | Free, active, payment retrying, grace, back to Free, suspended (see [subscription-and-pricing.md](subscription-and-pricing.md) section 4) |
| Expiring soon list | ❌ | MVP | Agencies ending in the next 7, 15, 30 days |
| Plan management | ❌ | MVP | Admin sets name, days, limits, features |
| Subscription management | ❌ | MVP | Assign plan, set or extend days, change limits, history with notes |
| Revenue, MRR, payment monitoring | ❌ | MVP basic, reports later | From Razorpay events |
| Account suspension | ❌ | MVP | Reason required, data preserved |
| Usage analytics | ❌ | MVP basic | Itineraries, PDFs, storage, active users |
| Platform settings | ❌ | MVP | Plan limits, grace days, announcement, feature flags |
| Support tickets | ❌ | V1.1 | Use email or a help desk at launch |
| Audit logs | ❌ | MVP | Filter by org, actor, action |
| Impersonation | ❌ | V1.1 | See security rules |

## B. Agency dashboard

| Feature | State | Release |
|---|---|---|
| Business overview, six-month trend | 🟡 | MVP |
| Total customers | ❌ | MVP |
| Total itineraries | 🟡 | MVP |
| Upcoming tours (next 30 days) | ❌ | MVP |
| Pending quotations | ❌ | MVP |
| Confirmed bookings | 🟡 | MVP |
| Revenue: booked, collected, outstanding | 🟡 | MVP |
| Today's follow-ups | 🟡 (filter only) | MVP |
| Team performance | ❌ | V1.1 |
| Recent activity feed | ❌ | V1.1 |

Every widget respects the viewer's permission and data scope.

## C. Itinerary builder

| Feature | State | Release | Notes |
|---|---|---|---|
| Day-wise creation | ✅ | MVP | |
| Destinations, hotels, transport | ✅ | MVP | |
| Sightseeing | 🟡 | MVP | Add activity catalogue with price |
| Meal plans | ✅ | MVP | |
| Pricing calculations | 🟡 | MVP | Server engine, persisted overrides, warning when no rate matches |
| Drag-and-drop reordering | ❌ | MVP | Days, routes, activities; keyboard alternative |
| Templates | ✅ | MVP | Add duplicate and starter library |
| Dynamic sections | 🟡 | MVP | Ordered, toggleable: inclusions, exclusions, policies, permits, custom |
| Autosave and unsaved warning | ❌ | MVP | |
| Customer quotations with versions | ❌ | MVP | Immutable once sent |
| PDF download | 🟡 | MVP | Browser "Save as PDF" from the share page, 2 to 3 layouts |
| Public share page | ❌ | MVP | Token link, expiry, revoke, view tracking, approve / request changes |
| Agency branding | ❌ | MVP | |
| AI-drafted day descriptions | ❌ | Later | |

## D. CRM and leads

| Feature | State | Release |
|---|---|---|
| Customer database with dedupe by phone | ❌ | MVP |
| Lead management, filters, import | ✅ | MVP |
| Status pipeline | 🟡 | MVP: New, Contacted/Follow-up, Quoted, Negotiating, Won, Lost with reason |
| Kanban view | ❌ | V1.1 |
| Follow-up reminders (in-app, email) | 🟡 | MVP |
| Communication history timeline | 🟡 | MVP: notes, emails sent, shares, views |
| Attachments | ❌ | V1.1 |
| Lead to booking conversion | ✅ | MVP, through accepted quotation |
| Customer history | ❌ | MVP |
| Website form per agency | 🟡 | MVP |
| Meta Lead Ads per agency | 🟡 | MVP (needs Meta app review) |
| Each agency connects its own WhatsApp: Meta Cloud API | 🟡 one company | MVP |
| Each agency connects its own WhatsApp: WAAgent | ❌ (code exists in another project) | MVP |
| Send itinerary link on WhatsApp | 🟡 one company | MVP |
| WhatsApp auto-capture of leads, assigned to staff | 🟡 | MVP |
| WhatsApp team inbox, including photos and documents | 🟡 | MVP |
| Bulk campaigns with consent and opt-out | 🟡 | MVP, switchable per plan |
| AI chatbot with agency's own packages and prompt | 🟡 | MVP, off by default, usage cap |
| One-click "Connect with Meta" (Tech Provider) | ❌ | Later |
| MCP access for AI assistants, per agency | 🟡 | V1.1, switchable per plan |
| Login only by WhatsApp code (from platform login number) | 🟡 | MVP |
| Shared WhatsApp number (send-only): all plans, higher limit on paid | ❌ | MVP |
| Paid agencies choose shared or own sender | ❌ | MVP with own WhatsApp |
| Shared email service, own SMTP on higher plans | 🟡 | MVP |
| Monthly message limits per plan | ❌ | MVP |

## E. Bookings

| Feature | State | Release |
|---|---|---|
| Create from quotation | 🟡 | MVP |
| Status: Confirmed, In tour, Completed, Cancelled | 🟡 | MVP |
| Advance, installments, balance | ✅ | MVP, atomic with void |
| Payment due schedule and reminders | ❌ | MVP |
| Receipts and GST invoices with own numbering | 🟡 | MVP |
| Documents (vouchers, tickets) | ❌ | V1.1 |
| Cancellation with charges | ❌ | MVP |
| Refund tracking | ❌ | MVP (record only) |
| Vendor bookings and payables, profit per booking | ❌ | Later |

## F. Team

| Feature | State | Release |
|---|---|---|
| Invite by mobile number | ❌ | MVP |
| Roles: Owner, Admin, Manager, Sales Executive, Staff | 🟡 | MVP |
| Custom roles | 🟡 (broken, B2) | V1.1, higher plans |
| WhatsApp, campaign and inbox permissions | ❌ | MVP |
| Data scope own / team / all | 🟡 | MVP |
| Assign leads, manual and round-robin | ✅ | MVP |
| Assign itineraries and bookings | ❌ | MVP |
| Activity tracking | ❌ | V1.1 |

Default permissions:

| Capability | Owner | Admin | Manager | Sales | Staff |
|---|---|---|---|---|---|
| View plan, request renewal | ✔ | view | | | |
| Agency settings | ✔ | ✔ | | | |
| Team and roles | ✔ | ✔ | invite sales/staff | | |
| Leads, customers | all | all | team | own | view assigned |
| Itineraries, quotations | all | all | team | own | view assigned |
| See cost and margin | ✔ | ✔ | ✔ | off by default | |
| Bookings | all | all | team | own | view and update tour |
| Record payments | ✔ | ✔ | ✔ | off by default | |
| Void, refund, delete | ✔ | ✔ | | | |
| Rate masters | ✔ | ✔ | edit | view | view |
| Export data | ✔ | ✔ | | | |

## G. Agency customization

| Feature | Release |
|---|---|
| Logo, brand colours | MVP |
| Business, contact, GSTIN, bank, UPI details | MVP |
| Default terms, inclusions, cancellation policy | MVP |
| PDF template choice and section settings | MVP |
| Email templates with variables | V1.1 |
| White-label share pages | MVP, switchable per plan |
| Custom domain for share pages | V1.1 or Later (feasible with CNAME and automatic TLS) |
| Custom sending domain | Later |

## H. Subscription

MVP: Free, Individual and Enterprise plans; Razorpay quarterly auto-pay; admin-set limits, features, dates and overrides; server enforcement; GST invoices; failed-payment handling; return to Free; history.

**Later:** monthly or yearly billing, coupons, revenue reports.

## I. Quick creation

| Feature | State | Release |
|---|---|---|
| Three-screen quick create with typed price | ❌ | MVP |
| Starter itinerary library and "Save as template" | 🟡 | MVP |
| Picture library from S3, own uploads on paid plans | ❌ | MVP |
| Voice create (speak once, confirm) | 🟡 transcription only | V1.1 |

Details in [subscription-and-pricing.md](subscription-and-pricing.md).

## Non-functional requirements

| Area | Target |
|---|---|
| API latency | p95 under 500 ms for lists at 50k leads per org |
| Share page | Opens within 2 s on 4G; prints cleanly to A4 |
| Availability | 99.5% monthly at launch |
| Scale | 500 agencies, 5,000 users on first architecture |
| Devices | Lead, follow-up, booking and share pages fully usable at 360 px |
| Locale | INR, Indian number format, IST by default, per-org timezone |
| Browser | Current Chrome, Edge, Safari, Firefox |

## Out of scope for MVP

Flight and hotel live inventory, accounting software, mobile apps, multi-currency, multi-language, marketplace between agencies.
