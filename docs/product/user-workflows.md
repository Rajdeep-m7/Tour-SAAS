# User Workflows

Paths are relative to `/api/v1`. All tenant operations follow the validation rules in [api.md](../architecture/api.md).

## End-to-end view

```mermaid
flowchart LR
  A[Enter mobile] --> B[WhatsApp code] --> C[Onboard] --> D[Invite team]
  D --> E[Lead or customer] --> F[Itinerary] --> G[Quotation] --> H[Share]
  H --> I{Customer}
  I -->|changes| F
  I -->|accepts| J[Booking] --> K[Payments] --> L[Tour] --> M[Complete]
```

## 1. New agency registration
- **Screens:** website → Sign up (mobile number) → enter WhatsApp code → agency name and terms. Name and email can be added later.
- **APIs:** `POST /auth/otp/request`, `/auth/otp/verify`, `/auth/register`.
- **Database:** user, organization, owner membership, system roles, settings, branding, Free plan, usage counters, shared senders; one transaction.
- **Permissions:** public, rate limited, captcha.
- **Notifications:** welcome message on WhatsApp; internal alert to your team.
- **Edge cases:** number already registered (log in instead); number not on WhatsApp (cannot sign up); duplicate agency name (allowed, slug suffixed); repeat sign-ups from the same number or GSTIN (stops repeated temporary Individual days; Free has no trial).

## 2. Logging in
- **Screens:** mobile number → code → dashboard.
- **APIs:** `POST /auth/otp/request`, `/auth/otp/verify`.
- **Database:** code (hashed), session.
- **Permissions:** public, rate limited.
- **Notifications:** code on WhatsApp from your login number.
- **Edge cases:** code expired or wrong 5 times; delivery delayed (resend after 60 seconds); lost or changed number (owner or support recovery); member of several agencies chooses one.

## 3. Agency onboarding
- **Screens:** setup checklist, not a wizard (see [quick-create-and-ux.md](quick-create-and-ux.md)); nothing blocks the first itinerary and each item is asked when first needed: business profile → logo and colours → GST and bank → destinations (pick starter library or add) → rate masters (import CSV, copy samples, or skip) → invite team. Progress checklist remains on the dashboard.
- **APIs:** `PATCH /organization/settings`, `/branding`, `POST /uploads`, `POST /library/:id/copy`, `POST /catalog/import`, `POST /organization/onboarding`.
- **Database:** settings, branding, copied catalogue records stamped with the new `org_id`.
- **Permissions:** owner or admin.
- **Notifications:** nudges at day 2 and 5 if incomplete.
- **Edge cases:** skip any step; resume later; large logo; invalid GSTIN format; unregistered for GST (disable tax invoices); CSV errors reported by row.

## 4. Creating an organization (additional agency for an existing user)
- **Screens:** organization switcher → Create new agency.
- **APIs:** `POST /auth/register` variant for a signed-in user, then `POST /auth/switch-organization`.
- **Database:** organization, membership, defaults, its own plan record.
- **Permissions:** any verified user; cap per user to limit abuse.
- **Notifications:** confirmation.
- **Edge cases:** each agency starts on Free; switching org must clear cached data in the browser.

## 5. Assigning a plan (super admin)
- **Screens:** Admin → Agency → Subscription: choose plan, start date, days or end date, optional limit changes.
- **APIs:** `GET /platform/plans`, `PUT /platform/organizations/:id/subscription`.
- **Database:** subscription; history entry; entitlements refresh.
- **Permissions:** platform admin only.
- **Notifications:** agency owner told the plan and end date.
- **Edge cases:** plan limits below current usage (existing records stay, new creates blocked); end date before start date; editing a plan affects agencies on it, so show how many before saving.

## 6. Adding team members
- **Screens:** Team → Invite (name, mobile, role) → invitee opens the link and enters a WhatsApp code → app.
- **APIs:** `POST /team/invitations`, `GET/POST /auth/invitations/:token`.
- **Database:** invite token; membership `invited` → `active`; new user only if the mobile number is new.
- **Permissions:** `team:add`; role no higher than inviter's; seat limit counts pending invites.
- **Notifications:** invite on WhatsApp from your login number; inviter told on acceptance.
- **Edge cases:** expired invite; already a member; invited number belongs to another agency (add membership); seat limit reached at acceptance; deactivating a member requires reassigning their open leads and bookings.

## 7. Adding a customer
- **Screens:** Leads → New (phone first, looks up existing customer) or Customers → New; CSV import; website form; Meta.
- **APIs:** `GET /customers/lookup`, `POST /customers`, `POST /leads`, `/leads/import`, `/public/forms/:key/leads`.
- **Database:** find or create customer; create lead; round-robin assignment (atomic); activity entry; reminder.
- **Permissions:** `leads:add`; public sources by form key.
- **Notifications:** assignee in-app and email.
- **Edge cases:** repeat enquiry; shared family phone; number formats and country code; no eligible assignee (goes to an unassigned queue visible to managers; fixes B12); spam; customer limit reached (**never drop an inbound lead**: store it and flag the limit).

## 8. Creating an itinerary
- **Screens:** lead → Build itinerary → choose blank, template or copy → specs → days (drag and drop) → pricing → preview.
- **APIs:** `GET /itineraries?lead_id=`, `POST /itineraries`, `PATCH /itineraries/:id`, `POST /pricing/preview`, catalogue reads.
- **Database:** itinerary draft with number from `counters`; usage counter; autosaves bump `revision`.
- **Permissions:** `itineraries:add/edit` within scope.
- **Notifications:** none.
- **Edge cases:** lead already has itineraries (list them, never auto-open someone else's; fixes B1); missing rate (warn, require manual price; fixes B8); two people editing; dates changed (re-evaluate season, keep overrides and flag them); hotel or route deleted later (snapshot names); monthly limit.

## 9. Generating a quotation
- **Screens:** pricing panel → options, discount, validity → Create quotation → preview.
- **APIs:** `POST /itineraries/:id/quotations`, `GET /p/{token}`.
- **Database:** immutable snapshot; version +1; earlier sent versions `superseded`; share link.
- **Permissions:** `quotations:add`; price override needs `pricing:override`.
- **Notifications:** manager alert if margin is below the agency minimum (V1.1).
- **Edge cases:** unresolved pricing warnings block sending; an expired or cancelled link shows a clear message.

## 10. Sharing with a customer
- **Screens:** Quotation → Send: email, WhatsApp link, copy link; **Download PDF** on the opened page.
- **APIs:** `POST /quotations/:id/send`, `/share-links`; public `GET /public/quotes/:token`.
- **Database:** share link (hashed token, expiry); activity entry; lead → `QUOTED`; view counts.
- **Permissions:** `quotations:send`; within the plan's message limit when using the shared sender.
- **Notifications:** customer email; executive told on first view.
- **Edge cases:** no email on record; bounce; link forwarded; link expired or revoked; link previews inflating views; superseded version shows a notice with the latest.

## 11. Customer approval
- **Screens:** public page → choose option → Accept or Request changes → OTP → confirmation.
- **APIs:** `POST /public/quotes/:token/accept` or `/request-changes`.
- **Database:** acceptance with name, time, IP; lead → `NEGOTIATING` on changes; notification.
- **Permissions:** token plus OTP.
- **Notifications:** executive and manager; customer acknowledgement.
- **Edge cases:** expired price; double accept; accept after supersede; verbal approval (staff records it with a note). Approval is not a booking until the agency confirms.

## 12. Converting quotation into booking
- **Screens:** Accepted quotation → Confirm booking (option, add-ons, travellers, advance, schedule).
- **APIs:** `POST /bookings`.
- **Database:** transaction: booking, advance receipt, itinerary `CONFIRMED`, lead `WON`, reminders for dues.
- **Permissions:** `bookings:add`; advance needs `payments:add`.
- **Notifications:** customer confirmation; operations team.
- **Edge cases:** already booked (409); walk-in without lead (create customer and quotation quickly); price changed since quote (requires new version); dates missing (block; today's code silently uses the current date).

## 13. Recording payments
- **Screens:** Booking → Collect payment → receipt.
- **APIs:** `POST /bookings/:id/payments`, `/void`, `/refunds`, receipt PDF.
- **Database:** transaction: receipt number, payment, booking balances and status; audit log.
- **Permissions:** `payments:add`; void and refund restricted.
- **Notifications:** receipt to customer; due reminders.
- **Edge cases:** double click (idempotency key); overpayment; split methods not summing; wrong entry (void, never delete); cheque bounce; back-dated entry.

## 14. Managing the tour
- **Screens:** Bookings calendar and "departing soon" → booking detail: travellers, documents, hotels, vehicle and driver, status.
- **APIs:** `PATCH /bookings/:id/status`, `/documents`, `POST /bookings/:id/cancel`.
- **Database:** status changes; documents; cancellation record; refund.
- **Permissions:** `bookings:edit`; cancel restricted.
- **Notifications:** 7-day and 1-day reminders; unpaid balance before departure; post-tour feedback (V1.1).
- **Edge cases:** automatic move to in-tour and completed by date, overridable; date change (recheck price, new invoice if needed); partial cancellation; natural-calamity disruption notes.

## 15. Subscription renewal
- **Screens:** agency: Plan page with days left and "Request renewal". Admin: expiring-soon list → Extend.
- **APIs:** `POST /subscription/request`, `POST /platform/organizations/:id/subscription/extend`.
- **Database:** new end date; history entry with note.
- **Permissions:** owner requests; only platform admin extends.
- **Notifications:** reminders 15, 7 and 1 day before the end date; admin told of requests; agency told of the new date.
- **Edge cases:** extending after expiry (days count from today, not the old date); duplicate clicks; request while suspended.

## 16. Subscription expiration

```mermaid
stateDiagram-v2
  [*] --> free
  free --> active: pays or admin assigns
  active --> retrying: auto-pay fails
  retrying --> active: paid
  retrying --> grace: retries used up
  grace --> active: paid
  grace --> free: grace ends
  active --> free: cancelled period ends
  free --> suspended: admin
  active --> suspended: admin
  suspended --> free: admin
```

- **Screens:** warning banner while retrying and in grace; on Free, an "Upgrade" button.
- **APIs:** `GET /subscription`; every write checks the dates.
- **Database:** nothing changes at expiry; the state comes from the dates.
- **Permissions:** on Free, all data stays viewable and exportable, and share links work.
- **Notifications:** on a failed payment, on grace and on return to Free, to the owner and the admin.
- **Edge cases:** data is never deleted for expiry; inbound leads still captured; end of day is calculated in IST.

## 17. Upgrading a subscription
- **Screens:** agency: "Request plan change". Admin: change plan on the agency screen.
- **APIs:** `POST /subscription/request`, `PUT /platform/organizations/:id/subscription`.
- **Database:** new plan; history entry; entitlements refresh.
- **Permissions:** owner requests; platform admin applies.
- **Notifications:** agency told when applied.
- **Edge cases:** applies immediately; admin chooses whether to keep the end date or reset it; a smaller plan with more members than allowed keeps them but blocks new invites.

## 18. WhatsApp enquiry to sale
- **Trigger:** a customer messages the agency's number.
- **Steps:** event saved → agency found by number → customer matched by phone → lead created or updated and **assigned** → AI replies if the agency switched it on → AI offers active packages and may send a package link → hands over on request or buying intent → staff reply in the inbox → quotation sent as a link.
- **Permissions:** inbox and lead access, scoped to the assignee; managers see the team.
- **Edge cases:** photo or document received (store and show it); repeated delivery (ignore); outside 24 hours (template only); "STOP" (record opt-out, do not change a booked lead); AI or WhatsApp unavailable (staff are alerted); agency plan expired (messages still captured, no AI or campaigns).

## 19. Bulk campaign
- **Trigger:** manager wants to message past or open enquiries.
- **Steps:** choose approved template → pick leads → system removes opted-out and invalid numbers → shows count and estimated Meta cost → confirm → queued send → report.
- **Permissions:** campaigns:manage only.
- **Edge cases:** Meta daily limit; token failure (stop and notify); restart (resume without resending); low quality rating (pause).
