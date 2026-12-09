# Documents and sharing: web page link, no Puppeteer

**Decision:** the server renders each document as a web page and shares only its link. Anyone viewing it saves a PDF with their own browser. The server makes and stores no PDF files. This replaces any other mention of server-made PDFs. "Rendered by the server" is the target; the first version serves the same page from the React app (see "In the current code"), and moving to server rendering is planned so WhatsApp link previews show a title and cover picture.

## How it works

1. The agency presses **Send**. The server saves a fixed copy of the itinerary, price, terms and branding.
2. It creates a long, random link such as `app.yourdomain.com/p/{token}`.
3. The link goes by WhatsApp, email or copy.
4. The traveller or agency opens the page and presses **Download PDF**, which opens the browser's print screen where they choose "Save as PDF".

## Rules

- The page is built on the server, so it opens fast and WhatsApp shows a preview with the trip title and picture. The preview shows no price or customer details.
- A print layout: A4, sensible page breaks, colours kept, buttons hidden.
- Pictures, styles and fonts come from your own storage.
- Links expire, can be cancelled, and are not listed by search engines.
- Changing a sent itinerary makes a new version; the old link says a newer one exists.

## Which documents

| Document | Who can open it |
|---|---|
| Itinerary | Anyone with the link |
| Booking receipt and tax invoice (add-on A2) | Signed-in agency staff, or a separate private link sent to that customer |
| AI chatbot package (add-on A9) | Anyone with the link; replaces the package PDF |

Platform admins open agency documents only through the logged support access.

## What changes for users

- WhatsApp carries a **link, not an attached file**. A new template with an "Open itinerary" link button is needed. Confirm WAAgent supports a link that changes per message.
- Email carries the link, with no attachment.
- Downloading takes two or three taps, and the screen differs between phones.
- Page breaks can differ slightly between browsers.
- Some in-app browsers cannot print. The page then says "Open in Chrome or Safari".

## Test before launch

Save a PDF from a long itinerary on Android Chrome, iPhone Safari, the browser opened from WhatsApp, and desktop Chrome and Edge. Check pictures, page breaks and prices.

## In the current code

Done 2026-12-09 (branch `document-links` in both repositories). The itinerary proposal, the tax invoice and the chatbot package are web pages at `/p/{token}`, the `puppeteer` package and the PDF upload routes are removed. Built as a page in the React app (not a server-built page), so the WhatsApp link preview shows a generic title and no trip picture. See [specs/2026-12-09-document-links-design.md](../specs/2026-12-09-document-links-design.md).
