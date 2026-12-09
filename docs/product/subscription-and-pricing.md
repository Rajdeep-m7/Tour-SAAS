# Subscription Plans

**Three plans:** Free, Individual (₹500/month) and Enterprise (custom). The super admin can change every limit and feature, and can set any agency's plan and days by hand.

This is about agencies using your software. Tour quotation pricing and traveller payments recorded on bookings are not affected.

## 1. Plans

**Decided prices (2026-12-09):** Free ₹0, Individual ₹500 per month, Enterprise custom. The limits below are suggested starting points; only the three prices are fixed.

| | Free | Individual | Enterprise |
|---|---|---|---|
| Price | ₹0 | ₹500 per month | Agreed, invoiced by you |
| Billing in the MVP | None | Paid outside the app (for example UPI); you set the plan and end date by hand | Same |
| New itineraries per month | 5 | 100 | Custom |
| Team members | 1 | 10 | Custom |
| Pictures | Your library only | Library and own uploads | Same |
| Ready itineraries | Use yours | Also save own | Same |
| Voice create per month | 3 | 100 | Custom |
| WhatsApp and email sender | Ours only | Ours or own, their choice | Ours or own |
| Messages per month on our WhatsApp | 20 | 500 | Custom |
| Inbox, campaigns, AI chatbot, WhatsApp leads | No | Yes, with own number | Yes, with own number |
| Bookings, payments, invoices | No | Yes | Yes |
| "Powered by" on documents | Shown | Removed | Removed |

There is no separate trial: Free is the trial. You can give any agency temporary Individual days.

## 2. What the admin controls

| Setting | Level | Notes |
|---|---|---|
| Plan name and description | Plan | Create as many plans as you like |
| Default duration in days | Plan | For example 30, 90, 365 |
| Team members | Plan, agency override | Blank means unlimited |
| Customers | Plan, agency override | |
| New itineraries per month | Plan, agency override | |
| Shared WhatsApp messages per month | Plan, agency override | Sent from your number; you pay for them |
| Shared emails per month | Plan, agency override | Sent from your email service |
| Own WhatsApp allowed | Plan, agency override | Upgrade feature |
| Own email allowed | Plan, agency override | Upgrade feature |
| Storage | Plan, agency override | |
| Features on or off | Plan, agency override | See §3 |
| Voice creates per month | Plan, agency override | |
| Start date, end date | Agency | Set by payment; admin can extend |
| Grace days | Platform default, agency override | Suggested start: 7 |
| Suspend or reactivate | Agency | Reason required |

Every change is saved in a history with who, when, old and new values, and an optional note.

## 3. Features that can be switched

Public share page, remove "Powered by", brand colours, customer approval, bookings and receipts, CSV import, website lead form, round-robin assignment, GST tax invoices, B2B partners, team reports.

Messaging and AI switches: WhatsApp connection, team inbox, bulk campaigns, AI chatbot, MCP access, Facebook lead ads. Suggested limits the admin can set: campaign messages per month, AI replies per month. AI usage costs you money unless each agency supplies its own key; decide this before launch.

Add these switches as the features ship: custom roles, audit log view, custom domain, public API.

## 3a. Shared and own accounts

Free agencies use your shared account. **Paid agencies choose** your shared account (with a higher limit) or their own, separately for WhatsApp and email, and can switch at any time in settings.

| | Your shared account (all plans) | Agency's own account (paid plans) |
|---|---|---|
| WhatsApp sender | Your company's number | Agency's number (WAAgent or Meta Cloud API) |
| Send itinerary link, booking and payment messages | Yes, fixed templates naming the agency | Yes, own templates |
| Customer replies, inbox, AI chatbot, bulk campaigns, WhatsApp leads | **No** | Yes |
| Email sender | Your address, agency's name, replies go to the agency | Agency's own SMTP |
| Monthly limit | Set by plan | Meta or provider limits; admin may also set one |
| Who pays message charges | You | Agency |

- Limit reached: sending stops until next month or a plan change. Staff can still copy the share link and send it themselves.
- Warn at 80%. Count a message when the provider accepts it; give it back if delivery fails.
- Login codes never count against an agency's limit.
- Downgrade: the own connection is paused, not deleted, and sending goes back to the shared account.
- If an agency's own connection fails, do **not** switch to the shared number automatically; show the error and let a paid agency choose to switch.
- A paid agency on the shared number gets the same send-only service as Free, with more messages: no inbox, chatbot, campaigns or WhatsApp leads.
- After switching to the shared number, the own connection can keep receiving, so the inbox still works if it stays connected.

## 4. Account states

| State | Meaning | Agency can |
|---|---|---|
| Free | No payment | Free limits |
| Active | Paid until end date | Plan limits |
| Payment retrying | Auto-pay failed; Razorpay retries for 3 days | Plan limits, with a banner |
| Grace | Retries failed | Plan limits for the grace days (suggested 7) |
| Back to Free | Grace over, or cancelled period ended | Free limits; all data stays viewable and exportable |
| Suspended | Set by admin | Nothing except contacting support |

Over a Free limit after moving down: nothing is deleted, existing share links work, extra members can view only. Data is never deleted because a plan ended.

## 5. Counting rules

| Metric | Counted when | Not refunded by |
|---|---|---|
| Itineraries | created or duplicated | deletion |
| Customers | current non-deleted total | n/a (deletion frees) |
| Seats | active members plus pending invites | n/a |
| Storage | sum of upload sizes | freed on delete |

Monthly counts reset each month from the plan start date. Warn at 80%. Inbound leads are never rejected for limits.

## 6. Backend enforcement

Hiding buttons is not enforcement. Every write passes these server checks:

1. **Agency status:** suspended → blocked.
2. **Plan dates:** after paid dates and grace, Free limits apply. The server checks the dates on each request, so a missed nightly job cannot extend access.
3. **Feature check:** a route-level guard for each switchable feature.
4. **Usage check:** the usage counter increases only if below the limit, in the same transaction as the create.
5. **Background jobs** (imports, scheduled work, integrations) run the same checks.

Tests cover each limit at limit − 1, limit and limit + 1, including parallel requests, and the dates on the last day, the first grace day and the first day back on Free (in IST).

## 7. Razorpay auto-pay (after the MVP)

**Not in the first launch.** The MVP has no payment integration: you collect ₹500 a month yourself and set the agency's plan, start date and end date in the admin screen. Everything below is the design for when Razorpay is added. The price is monthly, not quarterly, so use a monthly plan and ignore the ₹15,000 limit note, which no longer applies at ₹500.

From Razorpay's documentation, read 2026-12-08:

- Plan with `period: quarterly`, `interval: 1` (check in test mode; one page omits "quarterly"). A plan cannot be edited; make a new one to change price.
- Methods: UPI Autopay, cards, eMandate.
- **Keep the quarterly charge, including GST, at ₹15,000 or less.** Above that, UPI is limited and cards need the customer to approve every debit.
- UPI and eMandate subscriptions **cannot be changed**: switching plan means cancelling and approving a new one. One paid self-service plan keeps this simple.
- Failed debit: retried on the next 3 days, then the subscription halts.
- Fees: the pricing page shows different rates for subscriptions and standard payments. Get yours in writing.

**Rules**
- Activate only from a signature-checked webhook (or a server check), never from the browser returning.
- Handle each event once; compare with Razorpay daily.
- Send a GST invoice for each charge; cancel from inside the app; publish a refund policy.
- Card details never touch your server.
- Needed first: Razorpay business verification with Subscriptions enabled.

**Enterprise** is billed outside the app; you set the end date and limits.
