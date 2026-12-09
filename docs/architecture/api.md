# API Design (proposed)

This is the target contract. Existing endpoints are listed per module in [existing-features.md](../product/existing-features.md).

## 1. Conventions

- Base `/api/v1`. Existing `/api/*` paths stay as aliases until the frontend has moved.
- Auth: httpOnly cookies. Writes require a CSRF header.
- **Tenant validation (applies to every endpoint marked T):** org comes from the session; a client-sent `org_id` is rejected; every referenced ID must belong to that org; other tenants' records return `404`.
- Pagination `?page=1&limit=20` (max 100). Lists accept `search`, `sort`, filters.
- `Idempotency-Key` header on payment and booking creation.

Success:

```json
{ "success": true, "data": {}, "meta": { "page": 1, "limit": 20, "total": 134 } }
```

Error:

```json
{ "success": false, "error": { "code": "PLAN_LIMIT_REACHED", "message": "Monthly itinerary limit reached", "details": { "limit": 75, "used": 75 }, "request_id": "req_8f2" } }
```

| Status | Codes |
|---|---|
| 400 | VALIDATION_ERROR |
| 401 | UNAUTHENTICATED, SESSION_EXPIRED |
| 403 | PLAN_EXPIRED, PLAN_LIMIT_REACHED, FEATURE_NOT_IN_PLAN, FORBIDDEN, ORG_SUSPENDED, EMAIL_NOT_VERIFIED |
| 404 | NOT_FOUND |
| 409 | CONFLICT, STALE_REVISION, DUPLICATE |
| 429 | RATE_LIMITED |

Authorization notation: `module:action`. `public`, `auth` (any signed-in member), `platform` (platform admin with MFA). `(scope)` means results are limited to own, team or all records.

## 2. Authentication

| Method | Path | Auth |
|---|---|---|
| POST | /auth/otp/request (mobile) | public, rate limited |
| POST | /auth/otp/verify (mobile, code) | public, 5 attempts |
| POST | /auth/register (after a verified code) | public |
| POST | /auth/refresh, /auth/logout | auth |
| POST | /auth/change-phone | auth, codes on both numbers |
| GET | /auth/me | auth |
| POST | /auth/switch-organization | auth |
| GET, DELETE | /auth/sessions, /auth/sessions/:id | auth |
| POST | /auth/mfa/setup, /auth/mfa/verify | platform admin |
| GET, POST | /auth/invitations/:token, /auth/invitations/:token/accept | public |

```json
// POST /auth/register
{ "registration_token": "…from /auth/otp/verify", "name": "Priya Sen", "agency_name": "Himalaya Holidays", "email": null, "accept_terms": true }
// 201
{ "success": true, "data": { "organization_id": "o1", "plan": "free" } }
```

```json
// GET /auth/me → 200
{ "success": true, "data": {
  "user": { "id": "u1", "name": "Priya Sen" },
  "organization": { "id": "o1", "name": "Himalaya Holidays", "status": "active" },
  "role": { "key": "owner", "permissions": [ { "module": "leads", "actions": ["read","add","edit","delete"], "scope": "all" } ] },
  "entitlements": { "plan": "Free", "status": "free", "end_date": null, "limits": { "users": 1 }, "features": ["share_page"] } } }
```

## 3. Organizations and settings (T)

| Method | Path | Permission |
|---|---|---|
| GET, PATCH | /organization | auth / settings:edit |
| GET, PATCH | /organization/settings | settings:read / edit |
| GET, PATCH | /organization/branding | settings:read / edit |
| GET, POST | /organization/onboarding | settings:edit |
| GET, POST, DELETE | /organization/integrations, /:id | settings:edit |
| POST | /organization/domain, /organization/domain/verify | settings:edit + feature |
| POST | /organization/export | owner |
| DELETE | /organization | owner + fresh code |

```json
// PATCH /organization/branding
{ "primary_color": "#04392E", "pdf_template": "classic", "show_powered_by": false }
// 200 → { "success": true, "data": { "primary_color": "#04392E", "pdf_template": "classic", "show_powered_by": false } }
```

## 4. Users and team (T)

| Method | Path | Permission |
|---|---|---|
| GET, PATCH | /users/me | auth |
| GET | /team/members, /team/members/:id | team:read |
| POST | /team/invitations | team:add + seat limit |
| DELETE | /team/invitations/:id | team:edit |
| PATCH | /team/members/:id (role, manager, status, auto-assign) | team:edit |
| DELETE | /team/members/:id (with `reassign_to`) | team:delete |
| GET, POST, PATCH, DELETE | /team/roles, /team/roles/:id | roles:* (custom roles need feature) |
| GET | /team/members/:id/activity | team:read |

Rules: cannot grant permissions you do not hold; cannot change your own role; the last owner cannot be removed; system roles are not editable.

```json
// POST /team/invitations
{ "name": "Rahul", "phone": "+919800000001", "role_id": "r_sales", "manager_id": "u2" }
// 201
{ "success": true, "data": { "id": "inv1", "status": "invited", "expires_at": "2026-12-15T10:00:00Z" } }
```

## 5. Customers (T)

| Method | Path | Permission |
|---|---|---|
| GET, POST | /customers | customers:read(scope) / add + limit |
| GET, PATCH, DELETE | /customers/:id | customers:* |
| GET | /customers/:id/history | customers:read |
| POST | /customers/:id/merge | customers:delete |
| GET | /customers/lookup?phone= | customers:add |

```json
// POST /customers
{ "name": "Arun Das", "phone": "+919811111111", "email": "arun@example.com", "state_code": "19" }
// 409 when the phone already exists
{ "success": false, "error": { "code": "DUPLICATE", "message": "A customer with this phone exists", "details": { "customer_id": "c9" } } }
```

## 6. CRM: leads, activities, reminders (T)

| Method | Path | Permission |
|---|---|---|
| GET, POST | /leads | leads:read(scope) / add |
| GET | /leads/stats | leads:read(scope) |
| GET, PATCH, DELETE | /leads/:id | leads:* (scope) |
| PATCH | /leads/:id/status | leads:edit |
| POST | /leads/:id/assign, /leads/bulk-assign | leads:assign |
| GET, POST | /leads/:id/activities | leads:read / edit |
| POST | /leads/import | leads:add (async job) |
| GET, POST, PATCH | /reminders, /reminders/:id | auth (own) |
| GET, POST, PATCH, DELETE | /partners, /partners/:id | partners:* + feature |
| POST | /public/forms/:form_key/leads | public, rate limit, captcha |
| GET, POST | /webhooks/meta (Facebook lead ads) | public, signature |
| GET | /integrations/meta/connect, /integrations/meta/callback | settings:edit (T) |
| POST, PUT | /integrations/whatsapp (provider meta_cloud or waagent, with the agency's own keys; write-only) | settings:edit (T) |
| POST | /integrations/whatsapp/test | settings:edit (T) |
| POST | /webhooks/waagent/:connection_key, /webhooks/whatsapp/:connection_key | public, signature |
| DELETE | /integrations/:id | settings:edit (T) |

```json
// POST /leads/ld1/activities
{ "type": "call", "text": "Wants 4 star in Gangtok", "next_followup_at": "2026-12-12T11:00:00+05:30" }
// 201
{ "success": true, "data": { "id": "a1", "lead_status": "FOLLOW_UP", "reminder_id": "rm1" } }
```

## 7. Itineraries and pricing (T)

| Method | Path | Permission |
|---|---|---|
| GET, POST | /itineraries (filters: lead_id, status, assigned_to) | itineraries:read(scope) / add + limit |
| GET, PATCH, DELETE | /itineraries/:id | itineraries:* (scope) |
| POST | /itineraries/:id/duplicate | itineraries:add + limit |
| PATCH | /itineraries/:id/days/reorder | itineraries:edit |
| POST | /pricing/preview | itineraries:edit |

```json
// PATCH /itineraries/it1
{ "revision": 4, "days": [ { "day_id": "d1", "title": "Arrival", "overnight_stay": "Gangtok", "meal_plan": "MAP", "routes": [ { "route_id": "rp1", "vehicle_id": "v1", "count": 1 } ] } ] }
// 200 → { "success": true, "data": { "id": "it1", "revision": 5 } }
// 409 STALE_REVISION if someone else saved first
```

```json
// POST /pricing/preview  → body: { "itinerary_id": "it1", "pricing_inputs": { "global_markup_pct": 15 } }
{ "success": true, "data": { "options": [ { "category_name": "3 Star (Deluxe)", "cost_paise": 4200000, "markup_paise": 630000, "total_paise": 4830000 } ], "warnings": ["No rate card for Lachen, CP plan"] } }
```

Cost and markup fields are omitted for users without `pricing:view_cost`.

## 8. Packages and catalogue (T)

Same pattern for each: `GET, POST /{resource}`, `GET, PATCH, DELETE /{resource}/:id`, `PATCH /{resource}/:id/status`. Permission `catalog.{resource}:read|add|edit|delete`.

Resources: `destinations`, `hotels`, `hotel-categories`, `vehicles`, `route-prices`, `activities`, `suppliers`, `packages`, `day-templates`.
Extras: `POST /catalog/import`, `GET /library`, `POST /library/:id/copy`.
Delete returns `409` with the referencing records when the item is in use.

```json
// POST /destinations
{ "name": "Sikkim", "state_country": "Sikkim, India", "region": "Domestic" }
// 201 → { "success": true, "data": { "id": "ds1", "name": "Sikkim", "is_active": true } }
```

## 9. Quotations and sharing

| Method | Path | Permission |
|---|---|---|
| POST | /itineraries/:id/quotations | quotations:add (T) |
| GET | /quotations, /quotations/:id | quotations:read(scope) (T) |
| GET | /p/{token} (web page; target is server-rendered, today served by the React app; PDF is saved by the browser) | public link |
| POST | /quotations/:id/send (`channel`: email, whatsapp_link) | quotations:send (T) |
| POST, DELETE | /quotations/:id/share-links, /share-links/:id | quotations:send (T) |
| POST | /quotations/:id/accept (offline acceptance) | quotations:edit (T) |
| GET | /public/quotes/:token | public |
| POST | /public/quotes/:token/accept, /request-changes | public + OTP |

```json
// POST /quotations/q1/send
{ "channel": "email", "message": "Here is your plan", "expires_in_days": 7 }
// 202 → { "success": true, "data": { "job_id": "j1", "share_url": "https://app.example.com/p/9sKd…" } }
```

The recipient comes from the customer record. The API never accepts HTML.

```json
// POST /public/quotes/:token/accept
{ "option": "3 Star (Deluxe)", "name": "Arun Das", "otp": "482910" }
// 200 → { "success": true, "data": { "status": "accepted" } }
```

Public responses contain selling prices only, never cost or markup.

## 10. Bookings (T)

| Method | Path | Permission |
|---|---|---|
| GET, POST | /bookings | bookings:read(scope) / add |
| GET, PATCH | /bookings/:id (no money fields) | bookings:read / edit |
| PATCH | /bookings/:id/status | bookings:edit |
| POST | /bookings/:id/cancel | bookings:cancel |
| GET, POST, DELETE | /bookings/:id/documents | bookings:* |
| PUT | /bookings/:id/travellers, /payment-schedule | bookings:edit |

```json
// POST /bookings
{ "quotation_id": "q1", "option": "3 Star (Deluxe)", "addons": [ { "title": "Airport pickup", "amount_paise": 150000, "gst_rate": 5 } ], "advance": { "amount_paise": 1000000, "method": "UPI", "ref": "UTR123" } }
// 201 → { "success": true, "data": { "booking_code": "BKG-2026-0042", "total_paise": 4987500, "paid_paise": 1000000, "due_paise": 3987500 } }
```

Prices are read from the quotation; the client cannot set them.

## 11. Payments (traveller to agency, T)

| Method | Path | Permission |
|---|---|---|
| GET | /payments, /payments/:id | payments:read |
| POST | /bookings/:id/payments | payments:add |
| POST | /payments/:id/void | payments:void |
| POST | /bookings/:id/refunds | payments:refund |
| GET, POST | /invoices, /bookings/:id/invoices | invoices:* + feature |
| GET | /invoices/:id/view, /payments/:id/receipt (printable pages) | invoices:read |

```json
// POST /bookings/bk1/payments
{ "breakdown": [ { "method": "CASH", "amount_paise": 500000 }, { "method": "UPI", "amount_paise": 500000, "ref": "UTR9" } ], "paid_at": "2026-12-08" }
// 201 → { "success": true, "data": { "receipt_no": "REC-2026-0101", "due_paise": 2987500 } }
// 400 if the amount exceeds the balance
```

## 11a. WhatsApp and AI (T)

| Method | Path | Permission |
|---|---|---|
| GET | /whatsapp/connection, /whatsapp/templates | whatsapp:view |
| POST | /itineraries/:id/send-whatsapp (stored share link, lead's number) | itineraries:edit |
| GET | /conversations, /conversations/:id/messages | inbox:view, scoped to assignee |
| POST | /conversations/:id/messages, /takeover, /resume-ai | inbox:reply |
| GET, POST | /campaigns, /campaigns/:id/cancel, /campaigns/:id/report | campaigns:manage |
| PUT | /contacts/:phone/consent | inbox:reply |
| GET, PUT | /settings/ai | settings:edit |
| GET, DELETE | /api-tokens (MCP connections) | settings:edit |

| GET, PUT | /settings/senders (shared or own, per channel) | settings:edit; own needs plan feature |

Login code endpoints are in section 2.

## 12. Subscription (agency view, T)

| Method | Path | Permission |
|---|---|---|
| GET | /subscription | auth |
| GET | /subscription/usage | settings:read |
| POST | /subscription/request (renew or change plan) | owner |

These stay usable when the agency is read-only.

```json
// GET /subscription → 200
{ "success": true, "data": { "plan": "Individual", "status": "active", "start_date": "2026-12-08", "end_date": "2027-03-08", "days_left": 90 } }
```

```json
// POST /subscription/request  { "type": "renew", "message": "Please extend for 3 months" }
// 201 → { "success": true, "data": { "status": "sent" } }
```

Agencies cannot change their own dates or limits; payment webhooks and the super admin do. Billing endpoints are in section 12a.

## 12a. Billing, pictures and quick create (T)

| Method | Path | Permission |
|---|---|---|
| POST | /billing/subscribe, /billing/cancel | owner |
| GET | /billing/status, /billing/invoices | owner |
| POST | /webhooks/razorpay | public, signature |
| GET | /media/library?place= | auth |
| POST | /uploads | feature own_images |
| GET | /templates/suggest?place=&nights= | itineraries:read |
| POST | /itineraries/quick | itineraries:add, within limit |
| POST | /itineraries/voice-draft (audio) → fields to confirm | itineraries:add, within limit |

## 13. Analytics (T)

`GET /analytics/overview`, `/sales-trend`, `/upcoming-tours`, `/receivables`, `/lead-sources`, `/team-performance`, `/activity`. Permission `reports:read(scope)`; financial series need `reports:financial`. Export: `POST /reports/exports`.

```json
// GET /analytics/overview?from=2026-12-01&to=2026-12-31
{ "success": true, "data": { "new_leads": 84, "pending_quotes": 19, "bookings": 12, "booked_paise": 62000000, "collected_paise": 28000000, "due_paise": 34000000 } }
```

## 14. Notifications and support (T)

`GET /notifications`, `PATCH /notifications/:id/read`, `POST /notifications/read-all`, `GET, PATCH /notifications/preferences` (auth, own).
`GET, POST /support/tickets`, `GET /support/tickets/:id`, `POST /support/tickets/:id/messages` (auth).

## 15. File uploads (T)

| Method | Path | Permission |
|---|---|---|
| POST | /uploads (multipart: file, kind, entity) | permission of the target entity + storage limit |
| GET | /uploads/:id/url | same, returns short-lived signed URL |
| DELETE | /uploads/:id | same |

```json
// 201 → { "success": true, "data": { "id": "f1", "kind": "hotel_image", "size_bytes": 482113, "url": "https://…" } }
```

## 16. Super admin (`platform`, separate router and cookie)

| Method | Path |
|---|---|
| GET | /platform/dashboard, /platform/expiring, /platform/usage |
| GET | /platform/organizations, /platform/organizations/:id |
| POST | /platform/organizations/:id/suspend, /reactivate, /impersonate |
| GET, POST, PATCH | /platform/plans, /platform/plans/:id |
| GET, PUT | /platform/organizations/:id/subscription (plan, dates, limits) |
| POST | /platform/organizations/:id/subscription/extend |
| GET | /platform/organizations/:id/subscription/history |
| GET, PATCH | /platform/settings |
| GET, PATCH | /platform/tickets, /platform/tickets/:id |
| GET | /platform/audit-logs |

```json
// POST /platform/organizations/o1/subscription/extend  { "days": 90, "note": "Renewed for one quarter" }
// 200 → { "success": true, "data": { "end_date": "2027-03-22" } }

// POST /platform/organizations/o1/suspend  { "reason": "Payment fraud review" }
// 200 → { "success": true, "data": { "status": "suspended" } }
```

Every write here is audited. Platform endpoints do not return traveller data except through audited impersonation.
