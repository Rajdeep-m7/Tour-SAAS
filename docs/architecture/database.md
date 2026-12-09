# Database Design (MongoDB)

The existing schema is analysed in [project-audit.md §5](../audit/project-audit.md). This is the target.

## 1. Conventions

- `snake_case`, matching the current code.
- Types: `Id` ObjectId, `Str`, `Num`, `Int`, `Bool`, `Date`, `Enum`, `[ ]` array, `{ }` embedded.
- Every collection has `_id`, `created_at`, `updated_at`. Existing collections use `createdAt` / `updatedAt`; keep those names rather than renaming.
- Money: `Int` paise, suffix `_paise`.
- **Scope** column: **T** tenant (`org_id` required, plugin enforced), **P** platform (no tenant), **M** mixed.
- Tenant business records also carry `created_by Id`, `deleted_at Date?`.

## 2. ER diagram

```mermaid
erDiagram
  ORGANIZATION ||--o{ MEMBERSHIP : has
  USER ||--o{ MEMBERSHIP : joins
  ROLE ||--o{ MEMBERSHIP : grants
  USER ||--o{ SESSION : opens
  ORGANIZATION ||--|| BRANDING : has
  ORGANIZATION ||--|| SUBSCRIPTION : holds
  PLAN ||--o{ SUBSCRIPTION : defines
  SUBSCRIPTION ||--o{ SUBSCRIPTION_HISTORY : changes
  ORGANIZATION ||--o{ USAGE_COUNTER : tracks
  ORGANIZATION ||--o{ CUSTOMER : owns
  CUSTOMER ||--o{ LEAD : enquires
  LEAD ||--o{ ACTIVITY_LOG : timeline
  LEAD ||--o{ ITINERARY : drafts
  ITINERARY ||--o{ ITINERARY_DAY : embeds
  ITINERARY ||--o{ QUOTATION : versions
  QUOTATION ||--o| BOOKING : becomes
  BOOKING ||--o{ BOOKING_PAYMENT : receives
  BOOKING ||--o{ TAX_INVOICE : issues
  ORGANIZATION ||--o{ DESTINATION : owns
  DESTINATION ||--o{ HOTEL : contains
  HOTEL_CATEGORY ||--o{ HOTEL : classifies
  DESTINATION ||--o{ ACTIVITY : offers
  DESTINATION ||--o{ ROUTE_PRICE : serves
  VEHICLE ||--o{ ROUTE_PRICE : priced
  PACKAGE_TEMPLATE }o--o{ DESTINATION : covers
  B2B_PARTNER ||--o{ LEAD : refers
  ORGANIZATION ||--o{ NOTIFICATION : sends
  ORGANIZATION ||--o{ AUDIT_LOG : records
  ORGANIZATION ||--o{ SUPPORT_TICKET : raises
```

## 3. Identity and organization

| Collection (scope) | Fields | Relationships | Indexes |
|---|---|---|---|
| **users** (P) | name Str; phone Str (E.164, login); phone_verified_at Date; email Str? (contact only); mfa {enabled Bool, secret_enc Str} (platform admins); status Enum active, disabled; last_login_at Date | memberships, sessions | unique phone |
| **organizations** (P) | name Str; slug Str; owner_user_id Id; status Enum active, suspended, pending_deletion; suspended_reason Str; timezone Str; currency Str; country, state, state_code Str; onboarding {step Str, completed_at Date}; db_cluster Str | everything | unique slug; status; createdAt |
| **memberships** (T) | org_id; user_id Id; role_id Id; manager_id Id?; status Enum invited, active, deactivated; auto_assign_leads Bool; department Str | user, role | unique (org_id, user_id); (user_id); (org_id, status) |
| **roles** (T) | org_id; key Str; name Str; is_system Bool; permissions [{module Str, actions [Str], scope Enum own, team, all}] | memberships | unique (org_id, key) |
| **sessions** (P) | user_id; org_id (active org); refresh_hash Str; family_id Str; ip, user_agent Str; expires_at Date; revoked_at Date? | user | unique refresh_hash; user_id; TTL expires_at |
| **auth_tokens** (M) | type Enum otp, invite, phone_change; token_hash Str; phone Str; user_id?; org_id?; role_id?; attempts Num; expires_at; used_at? | | token_hash; (phone, type); TTL |
| **message_senders** (T) | org_id; channel Enum whatsapp, email; mode Enum shared, own; integration_id?; enabled Bool | organization | unique (org_id, channel) |
| **platform_admins** (P) | user_id; level Enum super, support, finance | user | unique user_id |

"Team members" are `users` joined through `memberships`; no separate collection. Permissions are a fixed list in code, stored per role as above.

## 4. Branding and settings

| Collection (scope) | Fields | Indexes |
|---|---|---|
| **org_settings** (T) | profile {legal_name, address, phones [Str], email, website}; tax {gstin, pan, sac_code, default_gst_rate Num, invoice_prefix}; bank_enc {beneficiary, bank, account_no, ifsc, branch, upi_id}; defaults {markup_pct Num, inclusions_html, exclusions_html, terms_html, cancellation_html, quote_validity_days Int}; lead {auto_assign Bool, last_assigned_user_id Id} | unique org_id |
| **branding** (T) | logo {key, url}; primary_color, accent_color Str; pdf_template Str; sections [{key, enabled, order}]; email_templates [{key, subject, body_html}]; custom_domain {host, verified_at}; show_powered_by Bool | unique org_id; unique sparse custom_domain.host |
| **integrations** (T) | type Enum meta_page, whatsapp_number, web_form; provider Enum meta_cloud, waagent (WhatsApp); webhook_key_hash Str; phone_number_id Str; waba_id Str?; template_map {}; last_event_at; health; external_id Str (page_id, phone_number_id or form_key); credentials_enc Str; allowed_origins [Str]; status | unique (type, external_id) |

**inbound_events** (M): provider; event_id; external_id; org_id?; payload {}; status Enum received, processed, failed, unmatched; attempts. Unique (provider, event_id); TTL 90 days. Leads also gain source `WHATSAPP` and `external_ref` (unique per org when present).

`org_settings.lead` replaces `autoassignstates`.

## 5. CRM

| Collection (scope) | Fields | Relationships | Indexes |
|---|---|---|---|
| **customers** (T) | code; name; phone; phone_e164; alt_phones [Str]; email; city, state, state_code; gstin; tags [Str]; marketing_consent {given Bool, at Date, source Str}; notes | leads, bookings | (org_id, phone_e164); (org_id, email); (org_id, name); unique (org_id, code) |
| **leads** (T) | existing fields kept (lead_code, destinations, travel_date, travellers, preferences, vehicles, source, lead_type, agent_id, call_notes, next_followup_date) plus customer_id Id; status Enum NEW, FOLLOW_UP, QUOTED, NEGOTIATING, WON, LOST; lost_reason; assigned_to Id; expected_value_paise. Make counts and durations Int | customer, partner, user, template | unique (org_id, lead_code); (org_id, status, createdAt); (org_id, assigned_to, status); (org_id, next_followup_date); (org_id, customer_id) |
| **activity_logs** (T) | entity_type Enum lead, customer, quotation, booking; entity_id; type Enum note, call, email, whatsapp, share_view, status_change, assignment; text; meta {}; actor_id? | any | (org_id, entity_type, entity_id, createdAt) |
| **reminders** (T) | entity_type; entity_id; assigned_to; due_at; status Enum pending, sent, done, cancelled; channel [Str] | lead, booking | (status, due_at); (org_id, assigned_to, due_at) |
| **attachments** (T) | entity_type; entity_id; file_id | uploads | (org_id, entity_type, entity_id) |
| **b2b_partners** (T) | current `agents` fields | leads, bookings | unique (org_id, agent_code); unique (org_id, company_name) |

Existing `call_notes` stay embedded for history; new entries go to `activity_logs`.

## 6. Catalogue (all tenant scoped)

| Collection | Fields | Index changes |
|---|---|---|
| **destinations** | current fields | unique (org_id, name) instead of name |
| **hotel_categories** | current rate cards; add valid_from, valid_to | unique (org_id, name) |
| **hotels** | current fields; add supplier_id | unique (org_id, hotel_code); (org_id, destination, stay_point) |
| **vehicles** | current | unique (org_id, name), (org_id, vehicle_code) |
| **route_prices** | current `vehiclerouteprices` | unique (org_id, route_pricing_code); (org_id, destinations); (org_id, from_point, to_point) |
| **activities** (new) | name; destination_id; type; description; duration_hours Num; price {mode Enum per_person, per_group, free; adult Num; child Num}; images [file]; is_active | (org_id, destination_id, is_active) |
| **suppliers** (new) | type Enum hotel, transport, activity, other; name; contacts; gstin; bank_enc; notes | (org_id, type, name) |
| **package_templates** | current; add cover_image, tags, source_library_id | (org_id, destinations.destination_id) |
| **day_plan_templates** | current | unique sparse (org_id, route_pricing_id) |

Keep the existing collection names in MongoDB during migration to avoid renames; the labels above are logical names.

## 7. Itineraries and quotations

**itineraries** (T): current fields plus customer_id; assigned_to; status Enum DRAFT, QUOTED, CONFIRMED, CANCELLED; current_quotation_id; revision Int (optimistic locking); pricing_inputs {global_markup_pct, per_category [{category_key, markup_pct, transport_override_paise?, hotel_override_paise?, final_override_paise?, rates_override {}}], line_overrides [{type Enum route, stay, meal; day_id; ref; amount_paise}]}.
Storing `pricing_inputs` fixes defect B7.
Indexes: unique (org_id, itinerary_code); (org_id, lead_id); (org_id, status, createdAt); (org_id, assigned_to).

**Itinerary days** stay embedded in `itineraries.days[]` (always read and written together, small, ordered): day_id Id (stable, for drag-and-drop and overrides); day_number Int; title; description; overnight_stay; preferred_hotels []; routes [{route_id, vehicle_id?, count}]; activities [{activity_id?, name, price_paise}]; sightseeing_points [Str]; meals {}; meal_plan Enum EP, CP, MAP, AP.

| Collection (scope) | Fields | Indexes |
|---|---|---|
| **quotations** (T) | quote_no; itinerary_id; lead_id; customer_id; version Int; snapshot {trip, days, sections, branding, terms}; options [{category_name, cost_paise, markup_paise, discount_paise, tax_paise, total_paise, per_person {}}]; pricing_warnings [Str]; valid_until; status Enum draft, sent, viewed, accepted, changes_requested, expired, superseded; accepted {option, at, name, ip}; pdf_file_id; created_by | unique (org_id, quote_no); unique (org_id, itinerary_id, version); (org_id, status, valid_until) |
| **share_links** (T) | quotation_id; token_hash; expires_at; revoked_at; view_count Int; last_viewed_at | unique token_hash; (org_id, quotation_id) |

## 8. Bookings and money

| Collection (scope) | Fields | Indexes |
|---|---|---|
| **bookings** (T) | current fields plus customer_id; quotation_id; assigned_to; travellers [{name, age, type}]; payment_schedule [{due_date, amount_paise, label}]; total_paise, paid_paise, refunded_paise, due_paise; status adds cancellation {at, by, reason, charge_paise} | unique (org_id, booking_code); unique (org_id, quotation_id) where not cancelled; (org_id, start_date); (org_id, booking_status, payment_status) |
| **booking_payments** (T) (today `paymentinvoices`) | receipt_no; booking_id; type Enum payment, refund; breakdown [{method, amount_paise, ref}]; amount_paise; received_by Id; paid_at; voided {at, by, reason}; idempotency_key | unique (org_id, receipt_no); unique sparse (org_id, idempotency_key); (org_id, booking_id) |
| **tax_invoices** (T) (new) | invoice_no (sequential per financial year); booking_id; bill_to {}; supplier {} snapshot; lines [{desc, sac, taxable_paise, rate, cgst, sgst, igst}]; total_paise; status issued, cancelled; pdf_file_id | unique (org_id, invoice_no) |
| **booking_documents** (T) | booking_id; type; file_id | (org_id, booking_id) |
| **counters** (T) | key (e.g. `booking:2026-27`); seq Int | unique (org_id, key) |

Balances are updated in a transaction with the payment insert.

## 9. Subscriptions

| Collection (scope) | Fields | Indexes |
|---|---|---|
| **plans** (P) | name; description; default_days Int; limits {users, customers, itineraries_per_month, pdfs_per_month, emails_per_month, storage_mb} (empty = unlimited); features [Str]; is_active Bool | unique name |
| **subscriptions** (T) | plan_id; is_admin_grant Bool (temporary Individual days given by the admin; there is no separate trial, Free is the trial); start_date Date; end_date Date; grace_days Int; limit_overrides {}; feature_overrides {}; updated_by Id | unique org_id; end_date |
| **subscription_history** (T) | action Enum assigned, extended, plan_changed, limits_changed, ended; days_added Int?; before {}, after {}; note Str; by_admin_id; at | (org_id, at) |
| **usage_counters** (T) | period Str (YYYY-MM or `lifetime`); metric; used Int | unique (org_id, metric, period) |

The state (active, grace, read-only) is worked out from the dates, not stored, so it cannot go stale. Increment usage with a single conditional update (`used < limit`) so parallel requests cannot exceed a limit.

| **billing_subscriptions** (T) | razorpay_subscription_id; razorpay_plan_id; method; status; current_start, current_end; cancel_at_period_end | unique razorpay_subscription_id; org_id |
| **billing_events** (P) | event_id; type; payload; processed_at | unique event_id |
| **platform_invoices** (T) | number; period; amount_paise; gst_paise; razorpay_payment_id; pdf_key | unique number; (org_id, createdAt) |
| **platform_media** (P, read-only to agencies) | place; aliases [Str]; tags [Str]; s3_key; width, height; source; licence; active | place; aliases |

`plans` also holds price_paise, billing_period, razorpay_plan_id. `package_templates` gains `scope` Enum platform, agency; platform ones are copied on use.

## 10. Platform operations

| Collection (scope) | Fields | Indexes |
|---|---|---|
| **notifications** (T) | user_id; type; title; body; link; read_at; channels | (org_id, user_id, read_at, createdAt); TTL 180 days |
| **uploads** (T) | key; mime; size_bytes; kind; visibility Enum public, private; entity ref | (org_id, kind); unique key |
| **audit_logs** (M) | org_id?; actor_id; actor_type Enum user, platform, system; action; entity_type; entity_id; before {}, after {} (redacted); ip; request_id | (org_id, createdAt); (actor_id, createdAt); (action) |
| **support_tickets** (T) | ticket_no; subject; priority; status Enum open, waiting, resolved, closed; messages [{author_id, from_platform, body, file_ids}]; assigned_admin_id | (org_id, status); (status, priority, updatedAt) |
| **platform_settings** (P) | key; value {} | unique key |
| **migrations** (P) | name; applied_at | unique name |

## 10a. WhatsApp, AI and MCP

| Collection (scope) | Fields | Indexes |
|---|---|---|
| **conversations** (T) | phone; lead_id; assigned_to; ai_enabled; human_takeover; last_inbound_at; last_outbound_at; unread | unique (org_id, phone); (org_id, assigned_to, last_inbound_at) |
| **messages** (T) | conversation_id; direction; sender Enum customer, staff, ai, system; type; text; media file_id; provider_message_id; delivery_status | (conversation_id, createdAt); unique (org_id, provider_message_id) |
| **campaigns** (T) | name; template; filters; totals; status; created_by | (org_id, createdAt) |
| **campaign_recipients** (T) | campaign_id; phone; lead_id; status; error; provider_message_id | (campaign_id, status) |
| **contact_consents** (T) | phone; status Enum opted_in, opted_out; source; at | unique (org_id, phone) |
| **ai_usage** (T) | month; replies; tokens; transcribed_seconds | unique (org_id, month) |
| **api_tokens** (T) | user_id; kind mcp; token_hash; scopes; expires_at; revoked_at | unique token_hash |

These replace chatsessions, whatsappmessagelogs, mcpoauthrecords and the unused ratelimits.

## 11. Tenant isolation strategy

| Class | Rule |
|---|---|
| T | Plugin adds and requires `org_id`; compound indexes lead with it |
| P | Reachable only by auth and platform services |
| M | `org_id` set when the record belongs to a tenant; tenant reads always filter by it |

## 12. Migration order

1. Create organizations, memberships, roles.
2. Backfill `org_id`.
3. Data repairs (invalid statuses, string numbers, duplicate codes), seed counters.
4. Swap indexes.
5. Extract customers.
6. Add `day_id` and `pricing_inputs`; recover overrides from `category_matrix` where present, otherwise lock stored totals.
7. Backfill quotations and convert money for bookings and payments.
8. Split chat sessions into conversations and messages; move campaign logs; record existing opt-outs.
9. Reconcile: document counts, sum of booking totals, sum of payments, balances.

Each step is a repeatable, logged script with a dry-run mode.
