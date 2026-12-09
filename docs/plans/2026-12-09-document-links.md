# Document Links Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace Puppeteer PDFs with shareable `/p/{token}` links. The page is drawn in the viewer's browser from a saved copy of the data.

**Architecture:** The backend saves a cleaned copy ("snapshot") of an itinerary, invoice or chatbot package in a new `DocumentLink` collection, under a random token. A public API returns the snapshot. A public React route draws it with the same layout components the staff preview uses, and "Download PDF" calls `window.print()`.

**Tech Stack:** Backend Express 5, Mongoose, TypeScript, `node:test` run with `tsx`. Frontend React 19, Vite, Tailwind, react-router, axios.

**Spec:** `docs/specs/2026-12-09-document-links-design.md`

## Global Constraints

- Backend work goes on branch `document-links` off `main` in `backend/`. Frontend work goes on branch `document-links` off `ui-ux-pass` in `frontend/`.
- Token: `crypto.randomBytes(32).toString('base64url')` (43 characters).
- Link URL: `${process.env.VITE_FRONTEND_URL}/p/${token}`.
- Expiry: itinerary and package 180 days; invoice 730 days.
- A snapshot is built only from database records, never from the request body.
- An itinerary snapshot never contains `hotelCost`, `transportCost`, `foodingCost`, `baseCost`, `markupAmt`, `markup_*`, `base_cost`, `vehicle_price`, route prices, `customer_phone` or `customer_email`.
- Unknown, expired and cancelled tokens all return `404 { success: false, message: 'This link has expired or was cancelled.' }`.
- The public response carries the header `X-Robots-Tag: noindex`, and the public page has `<meta name="robots" content="noindex">`.
- Keep the old `pdf_url` fields and the Cloudinary files. Screens use `share_url || pdf_url`.
- Backend test command: `npx tsx --test tests/*.test.ts` (run from `backend/`).
- Every commit ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Itinerary with no category matrix or no hotels.** The snapshot and page must still render, with an empty price table instead of a crash. Test in Task 1.
2. **Days whose `routes` are ids, not populated objects.** Snapshot builders must load the routes themselves and keep only `route_name`. Test in Task 1.
3. **A link for a record deleted after sharing.** The public link still opens, because it reads only the snapshot. Test in Task 4.
4. **The axios 401 interceptor on the public page.** A visitor with no session must not be sent to `/login`. Checked in Task 8.
5. **WhatsApp send failure while the template is not approved.** The API returns the WhatsApp error text with status 502, and the modal shows it. Test in Task 5.

---

## File map

Backend (`backend/`):
- Create `src/models/DocumentLink.ts`: the model.
- Create `src/services/documentLinks/snapshots.ts`: pure snapshot builders and their types.
- Create `src/services/documentLinks/links.ts`: create, find, cancel and view-count functions.
- Create `src/controllers/documentLink.controller.ts`: staff share and cancel handlers, plus the public handler.
- Create `src/routes/documentLink.routes.ts` (`/api/document-links`) and `src/routes/public.routes.ts` (`/api/public`).
- Modify `src/routes/itinerary.routes.ts`, `src/routes/booking.routes.ts`, `src/index.ts`, `src/services/whatsapp.service.ts`, `src/controllers/itinerary.controller.ts`, `src/controllers/booking.controller.ts`, `src/controllers/whatsappWebhookController.ts`, `src/services/aiChatService.ts`, `src/models/Itinerary.ts`, `src/models/Booking.ts`, `.env.example`, `package.json`.
- Delete `src/services/puppeteerPdf.service.ts` and `src/services/aiPdfGenerator.service.ts`.
- Tests: `tests/documentSnapshots.test.ts`, `tests/documentLinks.test.ts`, `tests/publicDocuments.test.ts`, `tests/itineraryWhatsApp.test.ts`.

Frontend (`frontend/src/`):
- Create `lib/documentTypes.ts` (snapshot types, the same shape as the backend), `components/documents/ProposalDocument.tsx`, `components/documents/InvoiceDocument.tsx`, `components/documents/print.css`, `pages/public/PublicDocumentPage.tsx`.
- Modify `Layout.tsx`, `lib/axios.ts`, `components/itineraries/ProposalPreviewModal.tsx`, `components/bookings/TaxInvoiceModal.tsx`, `components/itineraries/WhatsAppProposalModal.tsx`, `components/itineraries/EmailProposalModal.tsx`, `components/itineraries/CopyProposalModal.tsx`, `pages/itineraries/ItinerariesMasterPage.tsx`, `pages/bookings/BookingsMasterPage.tsx`, `pages/itineraries/ItineraryBuilderPage.tsx`.

---

### Task 1: Snapshot builders

**Files:**
- Create: `backend/src/services/documentLinks/snapshots.ts`
- Test: `backend/tests/documentSnapshots.test.ts`

**Interfaces:**
- Produces:
  - `type ItinerarySnapshot = { itinerary_code; title; start_date?; end_date?; duration_days?; duration_nights?; num_adults; num_children; rooms_count; adults_count?; extra_adults_count?; cwb_count?; cwob_count?; destinations: { destination_name: string }[]; days: SnapshotDay[]; vehicles: { vehicle_name: string; count: number }[]; cab_ac_preference?; special_notes?; customer_name?; categories: { categoryName: string; finalPrice: number }[]; hotels: { _id: string; name: string; website_url?: string }[] }`
  - `SnapshotDay = { day_number; title; description; overnight_stay?; meal_plan?; meals; sightseeing_points: string[]; preferred_hotels: { hotel_id?: string; hotel_name: string }[]; routes: { route_name: string }[] }`
  - `type InvoiceSnapshot`: every `booking.*` field `TaxInvoiceModal` reads (`booking_code, createdAt, customer_name, customer_phone, customer_email, lead_type, num_adults, num_rooms, package_title, selected_hotel_category, selected_category_price, start_date, addons, is_gst_applied, gst_rate, gst_amount, total_package_amount, total_paid_amount, due_balance_amount`), plus `agent?: { name; company_name?; gst_number? }`.
  - `type PackageSnapshot = { title; customer_name; travelers_label; prepared_on; destinations: { destination_name: string }[]; days: { day_number; title; description }[] }`. Match what `aiPdfGenerator.service.ts` prints today.
  - `buildItinerarySnapshot(itinerary: IItinerary, lookups: { routes: Map<string, string>; hotels: { _id: string; name: string; website_url?: string }[] }): ItinerarySnapshot`
  - `buildInvoiceSnapshot(booking: IBooking, agent?: { name: string; company_name?: string; gst_number?: string }): InvoiceSnapshot`
  - `buildPackageSnapshot(pkg: IPackageTemplate, lead: ILead, paxCount?: number): PackageSnapshot`
  - `loadItineraryLookups(itinerary: IItinerary): Promise<{ routes: Map<string, string>; hotels: ... }>`: one `VehicleRoutePrice.find` and one `Hotel.find` by the ids used in `days`.

- [ ] **Step 1: Write failing tests** in `tests/documentSnapshots.test.ts`:
  - `itinerary snapshot keeps only final price per category`: input with `category_matrix: [{ categoryName: 'Deluxe', hotelCost: 100, baseCost: 200, markupAmt: 50, finalPrice: 250 }]`, plus `customer_phone: '9999999999'` and `pricing.markup_amount: 50`. Assert `snapshot.categories` deep-equals `[{ categoryName: 'Deluxe', finalPrice: 250 }]`, and that `JSON.stringify(snapshot)` contains none of `hotelCost`, `baseCost`, `markupAmt`, `markup`, `9999999999`, `vehicle_price`.
  - `itinerary snapshot maps route ids to route names`: a day with `routes: ['r1']` and lookups `routes: new Map([['r1', 'Airport to Hotel']])` gives `days[0].routes` deep-equal to `[{ route_name: 'Airport to Hotel' }]`.
  - `itinerary without category matrix or hotels`: `pricing: { final_price: 0 }` and `days[0].preferred_hotels: []` give `categories: []` and `hotels: []`, with no throw.
  - `invoice snapshot copies totals`: assert that `total_package_amount`, `due_balance_amount` and `addons` are carried over.
  - `package snapshot labels travellers`: with `paxCount` 3, `travelers_label === '3 Person(s)'`; with it undefined, `'To be confirmed'`.
- [ ] **Step 2: Run** `npx tsx --test tests/documentSnapshots.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement** `snapshots.ts`. Copy fields by allowlist (build new objects field by field), never by spreading the record. Convert ObjectIds to strings.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit**: `feat: document snapshot builders without internal costs`

### Task 2: DocumentLink model and link service

**Files:**
- Create: `backend/src/models/DocumentLink.ts`, `backend/src/services/documentLinks/links.ts`
- Modify: `backend/src/models/Itinerary.ts` and `backend/src/models/Booking.ts` (add `share_url?: string`, default `''`)
- Test: `backend/tests/documentLinks.test.ts`

**Interfaces:**
- Consumes: the snapshot types from Task 1.
- Produces:
  - Model `DocumentLink` with fields `token` (unique index), `kind: 'itinerary' | 'invoice' | 'package'`, `ref_id`, `lead_id?`, `snapshot` (Mixed), `created_by?`, `expires_at`, `revoked_at?`, `view_count` (default 0), `last_viewed_at?`, plus timestamps. Add an index on `{ kind: 1, ref_id: 1, createdAt: -1 }`.
  - `createDocumentLink(input: { kind; refId: string; leadId?: string; snapshot: object; userId?: string }): Promise<{ token: string; url: string; expiresAt: Date }>`
  - `findActiveDocumentLink(token: string, now = new Date()): Promise<{ kind; snapshot; newerVersionUrl?: string } | null>`. This returns null when the token is not found, `revoked_at` is set, or `expires_at <= now`. `newerVersionUrl` is the URL of the newest non-revoked, unexpired link with the same `kind` and `ref_id` and a later `createdAt`.
  - `recordDocumentView(token: string): Promise<void>`: `$inc view_count`, set `last_viewed_at`.
  - `revokeDocumentLink(token: string): Promise<{ kind; refId: string } | null>`
  - `documentLinkUrl(token: string): string`
  - `LINK_LIFETIME_DAYS = { itinerary: 180, package: 180, invoice: 730 }`

- [ ] **Step 1: Write failing tests**, mocking `DocumentLink` methods with `t.mock.method` the way `tests/packagePagination.test.ts` does:
  - `creates a 43-character token, URL and expiry`: with `VITE_FRONTEND_URL='https://app.test'`, the URL matches `/^https:\/\/app\.test\/p\/[A-Za-z0-9_-]{43}$/`, and the itinerary expiry is 180 days ahead (to within 1 s).
  - `two links never share a token`: create 50 and assert they are all different.
  - `expired, revoked and unknown tokens return null`: three cases.
  - `older link reports the newer version URL`.
- [ ] **Step 2: Run** `npx tsx --test tests/documentLinks.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the model and `links.ts`.
- [ ] **Step 4: Run** the test. Expected: PASS. Then run `npx tsc --noEmit`. Expected: no errors.
- [ ] **Step 5: Commit**: `feat: DocumentLink model and link service`

### Task 3: Staff share and cancel endpoints

**Files:**
- Create: `backend/src/controllers/documentLink.controller.ts`, `backend/src/routes/documentLink.routes.ts`
- Modify: `backend/src/routes/itinerary.routes.ts`, `backend/src/routes/booking.routes.ts`, `backend/src/index.ts`
- Test: `backend/tests/documentLinks.test.ts` (add tests)

**Interfaces:**
- Consumes: Tasks 1 and 2.
- Produces:
  - `POST /api/itineraries/:id/share-link`, with `authorizePermission('Itineraries', 'edit')`. It returns `200 { success: true, share_url, expires_at, data: itinerary }`, sets `itinerary.share_url`, sets the itinerary `status` to `'PROPOSAL_SENT & FOLLOW_UP'`, and sets the linked lead's `status` to the same (exactly as `uploadItineraryPdf` did). It returns 404 for an unknown id.
  - `POST /api/bookings/:id/share-link`, with `authorizePermission('Bookings', 'edit')`. It returns `200 { success: true, share_url, expires_at }` and sets `booking.share_url`. The agent comes from `booking.agent_id` populated with `name company_name gst_number`.
  - `DELETE /api/document-links/:token`, behind `protect`. It loads the link and checks `authorizePermission`-equivalent edit rights on `Itineraries`, `Bookings` or `Masters_Templates` according to `kind` (the module names the existing routes use). It sets `revoked_at` and clears `share_url` on the record when the record still points at this token. It returns `200 { success: true }`.
  - Handler exports: `createItineraryShareLink`, `createBookingShareLink`, `revokeShareLink`.

- [ ] **Step 1: Write failing tests**, calling the handlers directly with mocked models and fake `req`/`res` objects:
  - `itinerary share link updates status and lead`: assert `Lead.findByIdAndUpdate` is called with `{ status: 'PROPOSAL_SENT & FOLLOW_UP' }`, and `res.body.share_url` starts with `https://app.test/p/`.
  - `share link ignores body`: a `req.body` of `{ htmlContent: '<script>x</script>', snapshot: { title: 'evil' } }` gives a saved snapshot whose `title` is the database record's title.
  - `unknown itinerary returns 404`.
  - `revoke clears share_url only when it matches`.
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement** the handlers and routes. Mount the new routes in `index.ts` with `app.use('/api/document-links', documentLinkRoutes)`.
- [ ] **Step 4: Run** `npx tsx --test tests/*.test.ts` and `npx tsc --noEmit`. Expected: all pass.
- [ ] **Step 5: Commit**: `feat: staff endpoints to create and cancel document links`

### Task 4: Public document API

**Files:**
- Create: `backend/src/routes/public.routes.ts`, plus `getPublicDocument` in `documentLink.controller.ts`
- Modify: `backend/src/index.ts` (mount at `/api/public` **before** any auth middleware; check that CORS allows the frontend origin)
- Test: `backend/tests/publicDocuments.test.ts`

**Interfaces:**
- Produces: `GET /api/public/documents/:token` returns `200 { success: true, kind, snapshot, newer_version_url? }`. Every failure returns the 404 from Global Constraints. The response always sets `X-Robots-Tag: noindex` and `Cache-Control: no-store`. A token that does not match `/^[A-Za-z0-9_-]{43}$/` returns the 404 without a database lookup.
- Rate limit: in-memory, per `req.ip`, 60 requests per 60 s, then `429 { success: false, message: 'Too many requests. Try again in a minute.' }`. Implement it as `createIpRateLimiter({ windowMs, max })` in the same routes file; a module-level Map is fine (single server).

- [ ] **Step 1: Write failing tests**:
  - `unknown, expired and revoked give identical 404 bodies`: deep-equal the three `res.body` values and the status code.
  - `malformed token is rejected without a query`: `DocumentLink.findOne` is not called for `'abc'`.
  - `success sets noindex header and counts a view`.
  - `deleted source record still serves`: `Itinerary.findById` returns null, and the response is still 200 (the handler never reads the source record).
  - `61st request in a minute gets 429`.
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** all backend tests and `tsc`. Expected: PASS. With the dev server running, `curl -i http://localhost:8000/api/public/documents/x` returns 404 and shows the `X-Robots-Tag` header.
- [ ] **Step 5: Commit**: `feat: public document API with noindex and rate limit`

### Task 5: WhatsApp and email send the link

**Files:**
- Modify: `backend/src/services/whatsapp.service.ts` (`sendTourItineraryWhatsApp`), `backend/src/controllers/itinerary.controller.ts` (`sendItineraryWhatsApp`), `backend/.env.example`
- Test: `backend/tests/itineraryWhatsApp.test.ts`

**Interfaces:**
- Produces:
  - `buildItineraryLinkMessage(opts: { to: string; title: string; token: string; url: string; templateName?: string }): object`. With `templateName` set, it returns a template payload with language `en`, a body parameter holding the title, and a `button` component (`sub_type: 'url'`, `index: '0'`, parameter `{ type: 'text', text: token }`). Without it, it returns `{ messaging_product: 'whatsapp', to, type: 'text', text: { preview_url: true, body: \`${title}\n\nView your itinerary: ${url}\` } }`.
  - `sendTourItineraryWhatsApp({ phone, shareUrl, title, itineraryCode })` reads `process.env.WHATSAPP_ITINERARY_LINK_TEMPLATE`. It no longer takes `pdfUrl`.
  - `sendItineraryWhatsApp` accepts `{ itineraryId, phone | recipientPhone }`. If the itinerary has no `share_url`, it creates a link first (reusing Task 3's itinerary logic, extracted as `shareItinerary(itineraryId, userId)` in `documentLink.controller.ts`). When the WhatsApp API rejects the message, it responds `502 { success: false, message: <WhatsApp error message> }`.
  - `.env.example`: add `WHATSAPP_ITINERARY_LINK_TEMPLATE=` with the comment `# Meta template with a URL button https://<domain>/p/{{1}}. Empty = send as text (24-hour window only).`
- Email: `sendItineraryEmail` is unchanged on the server. The frontend adds the link to the email HTML (Task 9).

- [ ] **Step 1: Write failing tests**: a test for the template payload shape, a test for the text payload containing the URL, and a test that a WhatsApp error `{ error: { message: 'Re-engagement message' } }` makes the controller respond 502 with that message.
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** all tests and `tsc`. Expected: PASS.
- [ ] **Step 5: Commit**: `feat: send itinerary link by WhatsApp`

### Task 6: Chatbot links, then remove Puppeteer

**Files:**
- Modify: `backend/src/controllers/whatsappWebhookController.ts:203-221`, `backend/src/services/aiChatService.ts:505-515`, `backend/src/index.ts` (remove `cleanupExpiredAIPdfs`), `backend/src/routes/itinerary.routes.ts` and `booking.routes.ts` (remove the `upload-pdf` and `upload-invoice-pdf` routes), `itinerary.controller.ts` and `booking.controller.ts` (remove `uploadItineraryPdf` and `uploadInvoicePdf`, plus their now-unused imports), `package.json`, `.env.example`
- Delete: `backend/src/services/puppeteerPdf.service.ts`, `backend/src/services/aiPdfGenerator.service.ts`

**Interfaces:**
- `SEND_MEDIA` in the webhook becomes: `createDocumentLink({ kind: 'package', refId: pkg._id, leadId: lead._id, snapshot: buildPackageSnapshot(pkg, lead, pax) })`, then `sendTextMessage(from, \`Your personalised tour proposal: ${url}\`)`, then `turn.reply_text = \`[Sent Proposal link]\n\n${turn.reply_text}\``. The failure messages say "link" instead of "PDF".
- `aiChatService` card: select and use `share_url` (fall back to `pdf_url`), set as `card.pdf_url` so the card shape is unchanged.

- [ ] **Step 1:** Update the webhook and `aiChatService`. Run `npx tsx --test tests/*.test.ts`. Expected: PASS (`whatsappPackages.test.ts` still passes).
- [ ] **Step 2:** Delete the files and routes listed above. Run `npm uninstall puppeteer` and remove `PUPPETEER_EXECUTABLE_PATH` from `.env.example`.
- [ ] **Step 3: Verify:** `grep -rni puppeteer src package.json .env.example` prints nothing; `npx tsc --noEmit` passes; all tests pass; the dev server starts and logs `running on port 8000`.
- [ ] **Step 4: Commit**: `refactor: chatbot sends package link; remove Puppeteer`

### Task 7: Split the drawing out of the two modals (frontend, no visible change)

**Files:**
- Create: `frontend/src/lib/documentTypes.ts`, `frontend/src/components/documents/ProposalDocument.tsx`, `frontend/src/components/documents/InvoiceDocument.tsx`, `frontend/src/components/documents/print.css`
- Modify: `frontend/src/components/itineraries/ProposalPreviewModal.tsx`, `frontend/src/components/bookings/TaxInvoiceModal.tsx`

**Interfaces:**
- Produces:
  - `documentTypes.ts`: the `ItinerarySnapshot`, `InvoiceSnapshot` and `PackageSnapshot` types, copied from Task 1.
  - `<ProposalDocument data={ItinerarySnapshot} />`: pure rendering of what the modal's print area shows today. Hotel website links come from `data.hotels`, not from `/api/masters/hotels`.
  - `<InvoiceDocument data={InvoiceSnapshot} />`: pure rendering of the invoice print area.
  - `toItinerarySnapshot(props: ProposalPreviewModalProps, hotels: any[]): ItinerarySnapshot` in `ProposalPreviewModal.tsx`, so the staff preview feeds the same component with unsaved builder data. It applies the same cost stripping: only `categoryName` and `finalPrice`.
  - `print.css`: `@page { size: A4; margin: 8mm; }`; `print-color-adjust: exact`; `.no-print { display: none }` under `@media print`; `.avoid-break { break-inside: avoid }` on each day block. Move the `.page-break` and `.avoid-break` rules from the old Puppeteer wrapper here.

- [ ] **Step 1:** Before changing anything, take Playwright screenshots of the proposal preview and the tax invoice for one demo itinerary and one demo booking, at 1366 px wide. Save them as `.playwright-mcp/before-proposal.png` and `.playwright-mcp/before-invoice.png`.
- [ ] **Step 2:** Extract the components and switch the modals to use them.
- [ ] **Step 3: Verify:** `npx tsc -b --noEmit` passes. Take the same screenshots again as `after-*.png` and compare them with the `before-*` ones: no visible difference apart from the removed upload overlay.
- [ ] **Step 4: Commit**: `refactor: shared ProposalDocument and InvoiceDocument components`

### Task 8: Public page `/p/:token`

**Files:**
- Create: `frontend/src/pages/public/PublicDocumentPage.tsx`
- Modify: `frontend/src/Layout.tsx` (route outside `ProtectedRoute` and outside the app shell), `frontend/src/lib/axios.ts` (skip the 401 → login redirect for URLs that start with `/api/public/`)

**Interfaces:**
- Consumes: `GET /api/public/documents/:token` (Task 4), and the components from Task 7.
- Behaviour:
  - Loading: a centred spinner.
  - 404 or 429: "This link has expired or was cancelled. Ask your travel agent for a new one." (for 429, show the server's message).
  - `kind: 'itinerary'` or `'package'` renders `ProposalDocument`; `kind: 'invoice'` renders `InvoiceDocument`.
  - `newer_version_url` shows a top banner (`.no-print`): "A newer version of this itinerary was sent." with a button "Open newest version".
  - A sticky `.no-print` "Download PDF" button calls `window.print()`.
  - In-app browser: if `navigator.userAgent` matches `/FBAN|FBAV|Instagram|WhatsApp|; wv\)/`, show a note under the button: "To download, open this page in Chrome or Safari."
  - Set `document.title` to the snapshot title, and add `<meta name="robots" content="noindex">` while mounted.

- [ ] **Step 1:** Implement the page and route, and change the interceptor.
- [ ] **Step 2: Verify:** `npx tsc -b --noEmit` passes. Then, in a logged-out Playwright browser, open a link created through the API. It renders without redirecting to `/login`; a made-up token shows the expired message; and print emulation (`emulateMedia print`) hides the button and banners. Take screenshots at 390 px and 1366 px.
- [ ] **Step 3: Commit**: `feat: public document page with print to PDF`

### Task 9: Replace the upload flows in the staff screens

**Files:**
- Modify: `ProposalPreviewModal.tsx`, `TaxInvoiceModal.tsx`, `WhatsAppProposalModal.tsx`, `EmailProposalModal.tsx`, `CopyProposalModal.tsx`, `ItinerariesMasterPage.tsx`, `BookingsMasterPage.tsx`, `ItineraryBuilderPage.tsx`

**Interfaces:**
- Consumes: `POST /api/itineraries/:id/share-link`, `POST /api/bookings/:id/share-link`, and `POST /api/itineraries/:id/send-whatsapp` (Tasks 3 and 5).
- Changes:
  - **ProposalPreviewModal:** remove the automatic upload effect, `handleUploadPdf`, the upload overlay and the "Sync Cloud PDF" button. Add a **"Create share link"** button (labelled "New share link" when a `share_url` exists). After a successful call, show the URL with a Copy button and call the renamed `onShareLinkCreated(url)` prop (renamed from `onPdfSyncSuccess`; update its callers). "Print" stays and calls `window.print()`.
  - **TaxInvoiceModal:** remove the automatic upload effect and its state. Add a "Share link" button that calls the booking endpoint and shows the URL with Copy.
  - **WhatsAppProposalModal:** remove the "Cloud PDF" banner and the pdf check. Send `{ phone }` to `/api/itineraries/:id/send-whatsapp`. On a non-2xx response, show `toast.error(res.data.message)`.
  - **Email:** add the link at the end of the email HTML, as `<a href="{share_url}">Open your itinerary</a>`, when `share_url` exists.
  - **Copy text and the lists:** use `share_url || pdf_url`. Rename "View Cloud PDF Proposal" to "View proposal". Remove the toast "Opening proposal preview to generate Cloud PDF…" and send directly instead.
  - Rename every `pdfUrl` prop that now carries the share link to `shareUrl`.

- [ ] **Step 1:** Make the changes.
- [ ] **Step 2: Verify:** `npx tsc -b --noEmit` and `npm run lint` pass. `grep -rniE "cloud pdf|upload-pdf|upload-invoice-pdf|Uploading PDF to cloud" src` prints nothing.
- [ ] **Step 3: Commit**: `feat: staff screens share links instead of PDFs`

### Task 10: End-to-end check

- [ ] **Step 1:** Restart both dev servers, and load demo data if the database has none (`npx tsx --env-file=.env ../demo-data.ts` from `backend/`).
- [ ] **Step 2:** In Playwright, logged in: open a demo itinerary's preview. Confirm no upload overlay appears. Create a share link, open it in a new logged-out context, and check the page and the newer-version banner after a second share. Do the same for a booking invoice. Cancel a link and confirm it shows the expired message.
- [ ] **Step 3:** Do not send a real WhatsApp message. Check the send button against a mocked failure only, or skip it and say so.
- [ ] **Step 4:** Report to the user. Include screenshots, test output, and what still needs them: the Meta template, `WHATSAPP_ITINERARY_LINK_TEMPLATE`, a real domain, and printing checks on real phones.
