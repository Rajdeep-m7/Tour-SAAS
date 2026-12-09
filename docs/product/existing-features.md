# Existing Features, Module by Module

Current code, 2026-12-08. Defect IDs (B#) are in [project-audit.md](../audit/project-audit.md); security IDs (S#) in [security-audit.md](../security/security-audit.md).

✅ works as designed in code · ⚠️ partial or defective · ❌ missing. Nothing was verified by running the app.

## Overview

| Module | Status | For SaaS |
|---|---|---|
| Login (password, WhatsApp code) | ⚠️ | Harden and extend |
| Users and roles | ⚠️ | Rework |
| Leads and follow-ups | ⚠️ | Reuse and extend |
| Customers | ❌ | Build |
| Itinerary builder and pricing | ⚠️ | Keep logic, move pricing to server |
| Package and day templates | ✅ | Reuse |
| Destinations, hotels, vehicles | ✅ | Reuse |
| B2B agents | ⚠️ | Reuse |
| Bookings, payments, tax invoice | ⚠️ | Rework money handling |
| Proposal PDF and sharing | ⚠️ | Rebuild server-side |
| WhatsApp sending | ⚠️ | Per agency |
| WhatsApp inbox | ⚠️ | Per agency |
| WhatsApp campaigns | ⚠️ | Per agency, consent, durable queue |
| WhatsApp AI chatbot | ⚠️ | Per agency, opt-in |
| Facebook and website leads | ⚠️ | Per agency |
| MCP access | ⚠️ | Per agency tokens |
| Dashboard | ⚠️ | Extend |
| Platform admin, subscriptions | ❌ | Build |

## 1. Authentication
- Email or phone with password, or a 6-digit code sent on WhatsApp; 7-day cookie.
- Missing: signup, password reset, invitations, sessions, MFA, limits (S10, S16, S22).
- SaaS: identity separate from agency membership. The login code must come from **your platform's** number, not an agency's.

## 2. Users and roles
- User CRUD, activate, password reset, auto-assign toggle, module permission matrix.
- Problems: B2, B3, S4, S5.
- SaaS: roles per agency, memberships, platform admin kept separate.

## 3. Leads
- List, filters, notes, follow-up dates, CSV import, hot-lead and confirmation-pending statuses, round-robin for website and Facebook leads, latest itinerary shown on each lead.
- Sources: manual, CSV, website (general, Sky Asia, Destin Asia), Facebook, Instagram, WhatsApp.
- Problems: B5, B11, B12, B17, S7.
- Missing: customer record, reminders and notifications, duplicate handling, bulk assign.

## 4. Itinerary builder and pricing
- Lead or saved itinerary → trip details → day plan → hotel category price cards (transport + stay + markup, seasonal rates, overrides) → save → preview.
- Pricing runs in the browser; the server stores what it is sent.
- Problems: B4, B7, B8, S8.
- Missing: autosave, versions, quotation record, validity, discount and tax at quote stage.

## 5. Masters
- Destinations (seasons, permits, places), hotels (rooms, rates, images), hotel category rate cards, vehicles and route fares, package templates (now with preserved supplier source details and pagination), day plan templates.
- Quotation maths reads **category** rate cards, not hotel room rates.
- Missing: activity catalogue with prices, supplier contacts and rate validity, CSV import.

## 6. B2B agents
- Partner company with GSTIN, credit limit and balance; leads, itineraries and bookings can be B2B.
- Credit limit and balance are never enforced or updated.

## 7. Bookings, payments, invoices
- Booking from itinerary with add-ons, GST and advance; installment receipts with split methods; tax invoice PDF.
- Problems: B6, B9, B13.
- Missing: cancellation with charges, refunds, receipt void, vendor payments, due schedule.

## 8. Proposal PDF and sharing
- The browser sends proposal HTML; the server makes a PDF and stores it on Cloudinary.
- Share by: **WhatsApp API** (PDF attached, using template `tour_itenary_share`), `wa.me` link, email, copy text, print.
- Problems: S2, S3, S24. PDF links are public and permanent.
- Missing: share page with view tracking and customer approval.

## 9. WhatsApp (official Meta Cloud API)
**Connection:** one number, token and business account from server settings.

| Part | What works | Gaps |
|---|---|---|
| Sending | Templates, text, documents, buttons; retries; delivery status; auth-failure warning | One number; template names in code |
| Incoming | Signature check; text, buttons and voice notes; creates a lead | Other media dropped (B18); no assignment (B17); no duplicate check (B20) |
| Inbox | Conversation list, reply within 24 hours, take over, resume bot, delete | Not scoped by user (S25); slow at scale (B22) |
| Campaigns | Bulk template send, reports, Excel export, cancel, resume after restart; 1,000 per hour | One campaign at a time, in memory; opt-out not enforced (S29); permissions (S23) |

## 10. AI chatbot
- Replies in the customer's language (English, Hindi, Bengali), suggests active packages, sends a package PDF, updates lead details and status, hands over to staff; per-person message limits.
- Uses OpenAI or Gemini; voice notes are transcribed by OpenAI.
- The prompt tells it never to invent packages or prices and to offer a staff-reviewed quote.
- Problems: B19, B23, S28. Sky Asia written into the prompt.
- SaaS: per-agency switch, prompt built from agency settings, usage cap and cost tracking.

## 11. MCP access (AI assistants)
- Claude, ChatGPT or Gemini can search destinations, hotels, vehicles, templates and itineraries (without customer contacts), and create or update **inactive** package templates for staff review.
- Sign-in by shared key or OAuth. Has tests.
- Problems: S27.
- SaaS: tokens tied to one agency and user; optional paid feature.

## 12. Facebook and Instagram lead ads
- One webhook; two Page configurations from server settings; leads auto-assigned.
- Problems: S9, B20.

## 13. Dashboard
- Today's leads (own, for most users), month's bookings and sales, conversion, master counts, chart, pending dues.
- Missing: upcoming tours, team performance, date filters, reports. Problems: S11, B16.

## 14. App shell
- Installable web app (PWA) with a mobile bottom bar. No offline editing.

## 15. Files, email, errors
- Cloudinary uploads (10 MB), folder per Sky Asia. SMTP email. Console logging, no central error handling or validation.

## 16. Platform administration
- None. `reboot_ai` is a hidden developer role.
