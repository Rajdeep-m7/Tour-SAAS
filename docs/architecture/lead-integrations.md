# Facebook, Instagram and WhatsApp Leads per Agency

Meta and WAAgent documentation checked on 2026-12-08. They change often, so check them again before building.

## 1. Today (current code)

- **WhatsApp:** official Cloud API for **one number** set in server settings. It sends itinerary PDFs, receives messages, creates leads, has a team inbox, bulk campaigns and an AI chatbot.
- **Facebook/Instagram:** one webhook with Page settings for two brands in server settings.
- **Gaps:** one company only; Facebook signature not enforced; WhatsApp leads are not assigned; photos and documents are dropped; no duplicate check; opt-out not applied to campaigns. See [project-audit.md](../audit/project-audit.md).

## 2. The idea

**Agencies start on your shared WhatsApp number. Paid plans may keep using it, with a higher limit, or connect their own account**, through either WAAgent or Meta Cloud API. Own tokens and keys are stored encrypted and never used for another agency. The rest of this document describes own accounts, except section 2a.

Each connection gets its **own webhook address**, so the address itself says which agency a message belongs to. The signature is then checked with that agency's secret.

```mermaid
flowchart TD
  A[Agency A: its WAAgent account] -->|webhook address A| W[Your software]
  B[Agency B: its Meta app] -->|webhook address B| W
  W --> V[Check signature with that agency's secret]
  V --> LA[Lead and chat in that agency only]
```

A phone number can be active in only one agency and one provider at a time. Facebook lead ads work differently: one app of yours, matched by Page ID (section 3).

## 2a. Your shared number

**Send-only for agency messages.** A customer's reply to a shared number cannot be reliably matched to one agency, and showing a chat to the wrong agency would leak data. So:

- Only your approved templates, for example: "{agency} has shared your itinerary for {trip}. Reply to them on {agency phone}." with an "Open itinerary" link button.
- A reply to the shared number gets an automatic answer giving the contact of the agency that last wrote. Nothing is stored in any agency's inbox.
- No campaigns, no AI chatbot, no free text typed by staff.
- Staff confirm the customer agreed to receive WhatsApp messages; "STOP" blocks that number for all shared messages.
- Per-agency limits, and you can switch one agency's shared sending off.

**Risks to accept**
- Blocks or reports caused by one agency lower the shared number's quality for every agency.
- WhatsApp policy forbids speaking for another business without permission and does not address one number serving many. Put the permission in your terms, name the agency in every message, and confirm with Meta or your provider before launch.

**Keep login and shared messaging separate**, and verify agencies before they send from your number. Separate numbers alone are not enough: see [messaging-protection.md](../security/messaging-protection.md).

## 3. Facebook and Instagram lead ads

**Agency does:** Settings → Integrations → Connect Facebook → log in → choose Page → done.

**System does:**
1. Gets a Page access token and stores it encrypted for that agency.
2. Subscribes the Page to lead events.
3. On an event: verifies the signature, saves it, finds the agency by Page ID.
4. Fetches the lead details with **that agency's** token.
5. Matches the phone to a customer, creates the lead (source Facebook or Instagram), assigns it by that agency's round-robin rule and notifies the person.

**Needed from you (once):** Meta app review with advanced access, then business verification. Meta's lead ads guide names `leads_retrieval` and `pages_manage_ads`; other guides also list `pages_show_list`, `pages_manage_metadata`, `pages_read_engagement` and `ads_management`. Confirm the list when you submit. Review can take weeks.

**Until approval:** agencies download leads from Meta and use the existing CSV import.

## 4. WhatsApp

### 4.1 Connecting

**Option A: WAAgent** (simpler for agencies)
1. Agency opens its WAAgent account and connects its number there. Its plan must include API access (not listed for the Free plan).
2. In your software: Settings → WhatsApp → WAAgent → paste the API key (`wa_live_…`).
3. Your software lists the numbers; the agency picks one.
4. Agency copies the webhook address shown into WAAgent (API & Webhooks → Webhooks), then pastes the signing secret (`wh_sec_…`) back. The first test request is answered before the secret is known, and nothing is stored from it.

**Option B: Meta Cloud API** (agency's own Meta app)
1. Agency creates a Meta business app and registers its number.
2. Pastes access token (long-lived), phone number ID, WhatsApp account ID and app secret.
3. Copies your webhook address and verify token into the app, and sets the app to Live.

Give agencies a step-by-step guide with screenshots, and a "Test connection" button. Offering assisted setup will matter for option B.

### 4.2 Before choosing option B

- **The number cannot also be used in the WhatsApp Business app.** An existing WhatsApp account on it must be deleted first. Keeping both ("coexistence") requires you to become a Meta Tech Provider.
- **Meta policy is not explicit.** Meta says a business using the API for its own account needs no app review, and that apps used by other businesses need advanced access. Its pages do not say whether pasting an agency's own token into your software is allowed. Confirm before launch.
- If this becomes a problem, add a "Connect with Meta" button later (Tech Provider and Embedded Signup).

### 4.3 What each option can do

| | Meta Cloud API | WAAgent |
|---|---|---|
| Send itinerary PDF (approved template) | Yes, with file name | Yes (`header_media` link); no file name option |
| Free text within 24 hours | Yes | Yes |
| Send a PDF or image as a normal reply | Yes | **No**: text or template only |
| Reply buttons | Yes | **No**: template buttons only |
| Receive messages and media | Yes | Yes |
| Delivery status | Yes | Only for messages sent through the API |
| Create templates from your software | Possible | No: read-only |
| Limits | Meta messaging tiers | Meta tiers plus WAAgent plan quotas |
| Cost to the agency | Meta charges | WAAgent plan plus Meta charges |

With WAAgent, the AI bot sends a PDF **link** instead of an attachment and numbered choices instead of buttons. Each option declares what it can do, and screens adapt.

WAAgent's pricing page listed Basic at ₹15,000 and Pro at ₹30,000, shown with yearly billing. Check the current price. Its docs do not describe use by a multi-company platform, so confirm with them.

### 4.4 Rules for both

- Each agency needs its own approved templates (`tour_itenary_share` and any others). Provide the wording; store the template mapping per agency.
- WhatsApp message charges: free-form replies are free for the first 1,000 per number each month; templates are charged (Meta, from 1 October 2026).
- WAAgent retries a failed webhook 8 times over about 21 hours. After 3 days of failures it pauses, and **messages during a pause are not queued**. Alert on failures.
- Login codes come from your separate login number, never from an agency's or the shared one.

### 4.5 Incoming message

Verify signature → save event once (unique ID) → reply "received" → background job: match customer by phone → add to open lead or create one, **assign it** → store message and media → AI reply if switched on.

### 4.6 Reuse from your other projects

- `skyAsiaCRM` (already copied): Meta sending, inbox, campaigns, AI bot.
- `rebootCRM/backend/src/modules/whatsapp`: a provider interface, a WAAgent provider, signature check and a saved-event queue. Build both options behind that interface.
- Confirm you may reuse that code in a product you sell.

## 5. Settings each agency manages on its own

Connected Pages and numbers, connection status, which staff receive leads per channel, round-robin on or off, default destination per Page, working hours for assignment, disconnect.

## 6. Reliability and safety

| Risk | Handling |
|---|---|
| Meta sends an event twice | Unique event ID; Meta lead ID and message ID stored on the lead |
| Server down or processing fails | Event is saved first, then processed by a background job with retries |
| Missed lead events | Daily catch-up fetch per connected form (Meta keeps lead data about 90 days) |
| Token revoked or expired | Mark "reconnect needed" and notify the agency owner |
| Same person on Facebook and WhatsApp | One customer by phone; new enquiry is added to the open lead |
| Individual plan expired | Leads are still captured |
| Agency disconnects or leaves | Delete tokens, unsubscribe the Page or number |
| Fake requests to the webhook | Signature check on the raw body |

## 7. Moving the current company

Its number and Pages become the first connection records, owned by tenant 1 (or two tenants if Sky Asia and Destin Asia are separate businesses). Templates must exist in each agency's own WhatsApp account. Remove the server-setting credentials after messages and leads arrive through the new path.

## 8. Order of work

1. Now: the Phase 0 fixes.
2. Early: Meta business verification and app review for Facebook lead ads; confirm the two open questions with Meta and WAAgent.
3. Phase 5: WAAgent connection, then Meta connection, then inbox and sending, campaigns, AI.
4. Later: "Connect with Meta" button (Tech Provider) if agencies want it.

## Sources

- [WhatsApp pricing](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)
- [Embedded Signup](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/overview)
- [Onboarding WhatsApp Business app users](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/onboarding-business-app-users)
- [WAAgent API reference](https://waagent.in/docs/api) and [pricing](https://waagent.in/pricing)
- [Meta app review for own versus other businesses](https://developers.facebook.com/documentation/business-messaging/whatsapp/solution-providers/app-review)
- [Lead Ads guide](https://developers.facebook.com/documentation/ads-commerce/marketing-api/guides/lead-ads)
