# Design: document links instead of Puppeteer PDFs

Date: 2026-12-09. Status: approved and built (branch `document-links`).
Follows the decision in [../documents-and-sharing.md](../architecture/documents-and-sharing.md).

## Why

The server should stop making PDF files. Puppeteer needs Chrome on the server, uses a lot of memory, is slow, and depends on the Tailwind CDN and Google Fonts loading inside a headless browser. Instead, every document gets its own link. The viewer's browser draws the page, and anyone who wants a PDF presses **Download PDF**, which opens the browser's print screen ("Save as PDF").

## Goals

- Remove the `puppeteer` package and `puppeteerPdf.service.ts` completely.
- Itinerary proposal, tax invoice and chatbot package each open from a link that needs no login.
- WhatsApp, email, copy-link and the chatbot send that link, not a file.
- The shared page looks the same as today's preview, and prints cleanly on A4.

## Non-goals (for this change)

- Trip title and picture in WhatsApp's link preview. This needs a page built by the server; it can be added later as a small backend route.
- Multiple agencies (tenant isolation). Links are stored so an agency ID can be added later.
- A screen for listing or managing all links. Only "cancel link" exists, on the itinerary and booking.

## Anti-goals (a failure even if it works)

- The public page shows internal costs: hotel cost, base cost or markup. Only the final price per category.
- A link can be guessed, or found by search engines.
- The public page shows HTML that someone sent in a request. The page only shows data the server saved from the database.
- Old links in messages already sent stop working.

## Approaches considered

1. **Page in the React app (chosen).** A public page at `/p/{token}` loads saved data from a public API and draws it with the existing proposal and invoice layouts. Cheapest, and the shared page matches the preview exactly. Cost: generic WhatsApp link preview, first load fetches the app bundle.
2. **Page built by the backend.** Best preview and fastest load, but the layouts must be rewritten on the server and kept in step by hand.
3. **Save the HTML the browser sends.** Ruled out: anyone who can call the endpoint could publish their own content under the agency's name (security audit S2/S24).

## How it works

### 1. Saved copy and link (backend)

New model `DocumentLink`:

| Field | Meaning |
|---|---|
| `token` | 32 random bytes, base64url (43 characters). Unique index. |
| `kind` | `itinerary`, `invoice` or `package` |
| `ref_id` | the Itinerary, Booking or PackageTemplate it came from |
| `lead_id` | optional, for tracking |
| `snapshot` | the data the page needs, copied at the moment of sharing (below) |
| `created_by` | user ID, or empty for the chatbot |
| `expires_at` | itinerary and package: 180 days; invoice: 2 years |
| `revoked_at` | set when staff cancel the link |
| `view_count`, `last_viewed_at` | how often it was opened |

The **snapshot** is built on the server from the database records, never from the request body:

- **Itinerary:** title, dates, days and nights, travellers and rooms, destinations, each day (title, description, pictures, hotel names, activities), vehicles, cab AC choice, special notes, customer name, and per hotel category **only the name and final price**. Company branding (name, logo, contact) as currently hardcoded in the preview.
- **Invoice:** everything `TaxInvoiceModal` shows now: booking and invoice number, customer, package, base rate, add-ons, GST, totals, paid and due amount.
- **Package (chatbot):** what `aiPdfGenerator.service.ts` puts in its PDF now: package days, traveller count, customer name, date.

Creating a link: `POST /api/itineraries/:id/share-link` and `POST /api/bookings/:id/share-link`, using the existing login and permission checks (Itineraries edit, Bookings edit). Each call makes a **new** link with a fresh snapshot and stores its URL on the record as `share_url`. The URL is `{VITE_FRONTEND_URL}/p/{token}`.

Itinerary: creating the link also does what `upload-pdf` does today: status becomes "Proposal sent & follow up", and the same for the linked lead.

Cancelling: `DELETE /api/document-links/:token` (staff with edit permission on the record).

### 2. Public API

`GET /api/public/documents/:token`, with no login:

- Returns `{ kind, snapshot, newer_version_url? }`.
- 404 with the same message for unknown, expired and cancelled links, so nobody can tell which links exist.
- `newer_version_url` is set when a newer link exists for the same itinerary, so the page can say "A newer version of this itinerary was sent" with a link to it.
- Adds one to `view_count`.
- Header `X-Robots-Tag: noindex`; rate limited per IP (reuse the existing RateLimit model).

### 3. Public page (frontend)

- Route `/p/:token` in `Layout.tsx`, **outside** `ProtectedRoute`, with no sidebar or app chrome.
- The drawing part of `ProposalPreviewModal` moves into a component that only draws, `ProposalDocument`. The modal and the public page both use it, so they cannot drift apart. The same for `TaxInvoiceModal` → `InvoiceDocument`. The chatbot package reuses `ProposalDocument` with its own data.
- A **Download PDF** button calls `window.print()`. Print styles: A4, 8 mm margins, colours kept, buttons and banners hidden, day blocks kept from splitting across pages.
- Inside WhatsApp's or Instagram's in-app browser, printing may not work: the page then shows "Open in Chrome or Safari to download".
- `<meta name="robots" content="noindex">` on this page.
- States: loading, not found or expired ("This link has expired or was cancelled. Ask your travel agent for a new one."), and the newer-version banner.

### 4. Where links replace PDFs

| Place | Today | After |
|---|---|---|
| Proposal preview "Save / sync" | posts HTML to `upload-pdf` | calls `share-link`, shows the URL |
| WhatsApp proposal send | template `tour_itenary_share` with PDF attached | new template with the link (below) |
| Email proposal | HTML in the email body | unchanged, plus an "Open itinerary" link in the email |
| Copy proposal text | includes `pdf_url` | includes `share_url` |
| Itinerary and booking lists "View PDF" | opens Cloudinary PDF | opens `share_url` ("View") |
| Tax invoice | auto-uploads a PDF when opened | "Share link" button calls `share-link`; printing stays as it is |
| Chatbot package | makes and sends a PDF file | creates a `package` link and sends it as a text message (the customer has just written, so the 24-hour window is open) |
| Chatbot "matched itinerary" card | uses `pdf_url` | uses `share_url` |

Old records keep their `pdf_url`, and Cloudinary files are not deleted, so old messages still open. Screens show `share_url` when there is one, and fall back to `pdf_url`.

### 5. WhatsApp template

A new Meta template is needed, e.g. `tour_itinerary_link`: body text with the trip title, and a **URL button** `https://{domain}/p/{{1}}` where `{{1}}` is the token. The template name comes from a new setting `WHATSAPP_ITINERARY_LINK_TEMPLATE`.

Until Meta approves it (or if the setting is empty), the send uses a **plain text message** with the link. That only reaches customers who wrote in the last 24 hours. The send screen shows WhatsApp's error clearly when it fails, instead of saying it was sent.

**Needs you:** submit the template to Meta. Note: a URL button needs a fixed domain; `localhost` cannot be used for real sends.

### 6. Removing Puppeteer

Delete `puppeteerPdf.service.ts`, the `upload-pdf` and `upload-invoice-pdf` routes and handlers, PDF generation in `aiPdfGenerator.service.ts` (rename to a package-link service), the AI PDF cleanup job in `index.ts`, the `puppeteer` package, and `PUPPETEER_EXECUTABLE_PATH` from `.env.example`.

## Constraints

- No git in the root folder; backend and frontend are separate repositories. The frontend has 65 uncommitted files: commit them **before** this work starts, so this change can be reviewed on its own.
- Backend: Express 5, Mongoose, TypeScript, `tsx`. Frontend: React 19, Vite, Tailwind, react-router.
- `VITE_FRONTEND_URL` on the backend must be the public frontend address in production.

## Testing

- Backend: a snapshot never contains hotel cost, base cost or markup; an unknown, expired and cancelled token all give the same 404; a new link marks the older one as having a newer version; a link cannot be created without the right permission.
- Frontend: the public page opens without logging in; the preview modal looks the same as before.
- By hand: save a PDF from a long itinerary in desktop Chrome and Edge, Android Chrome, iPhone Safari, and the browser opened from WhatsApp. Check pictures, page breaks and prices.

## Left to the builder

- Exact snapshot field names, and how the old `pdf_url` fallback is shown.
- How the drawing code is split out of the two modals, as long as the modal looks unchanged.
- Rate limit values for the public API.
