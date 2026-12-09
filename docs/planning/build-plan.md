# Step-by-step build plan

Plans only, no code. This is the **order of work to follow**; it replaces the phase order in [roadmap.md](roadmap.md). Time estimates assume two full-stack developers and part-time QA, and are not commitments.

- **Part 1** gives a complete product you can launch.
- **Part 2** holds the large features. The product works without every one of them.

Do Part 1 in order. Finish each "Done when" before moving on.

Built for **50–100 agencies**; see [scaling.md](../architecture/scaling.md).

## The journey that must work at launch

Agency enters mobile number → gets WhatsApp code → gives agency name → chooses a ready itinerary → edits days and pictures → types a price → sends it by WhatsApp or copies the link → traveller opens it → agency tracks the customer. You manage agencies and plans from the admin screens.

## Summary

| Step | What | Weeks |
|---|---|---|
| 1 | Safety fixes | 2–3 |
| 2 | Project foundations | 3 |
| 3 | Many agencies, one database | 5 |
| 4 | Sign in, signup, team | 3 |
| 5 | Make and share itineraries | 6–7 |
| 6 | Send from your WhatsApp | 2 |
| 7 | Plans and your admin screens | 3 |
| 8 | Test, closed beta, launch | 4–5 |
| | **Part 1 total** | **about 28–31** |

## Step 0: Start in week 1 (waiting time, little coding)

These depend on other people, so late starts delay launch.

- [ ] Meta business verification; one login code template and the itinerary share templates.
- [ ] Ask Meta and WAAgent the open questions in [messaging-protection.md](../security/messaging-protection.md) and [lead-integrations.md](../architecture/lead-integrations.md).
- [x] ~~Razorpay business verification~~ Not needed for the MVP; do it before adding Razorpay (A1).
- [x] Decided 2026-12-09: name Reboot Tour (temporary); no migration, new database, Sky Asia and Destin Asia code reused; prices Free, Individual ₹500/month, Enterprise custom. See [decision-log.md](../decision-log.md).
- [ ] Write your 20 most sold trips as starter itineraries.
- [ ] Collect pictures you have the right to share, with source and licence recorded.
- [ ] Buy the domain; engage a lawyer for terms and privacy.

---

# Part 1: The product that launches

## Step 1: Safety fixes
- [ ] 1.1 Change all exposed passwords and keys. Require the login secret at start (it is currently read before the settings file loads, so a built-in one is used).
- [ ] 1.2 Limit login code sends and guesses (S22, S10).
- [ ] 1.3 Add permission checks to roles, WhatsApp and password reset (S4, S5, S23).
- [ ] 1.4 Send email and WhatsApp only from stored data (S2, S24).
- [ ] 1.5 Reject unsigned or wrong webhooks; strict allowed origins and security headers (S9, S26, S12, S19).
- [ ] 1.6 Fix lost custom roles, shared role overwrite, repeated numbers, lost markup and silent fallback prices (B2, B3, B4, B7, B8).

**Done when:** each fix is checked on a test server. If Sky Asia runs this code live, apply the fixes there too.

## Step 2: Project foundations
- [ ] 2.1 Git repository, test server, separate test database.
- [ ] 2.2 Input checking, error handling, logging.
- [ ] 2.3 Automatic tests that block a bad merge; 20–30 real itinerary prices saved as price tests.
- [ ] 2.4 Switches to turn features off on the **server and screen**. Turn off inbox, campaigns, AI chatbot, MCP, Facebook leads, bookings and own WhatsApp. Keep the code.
- [ ] 2.5 Add the job queue and separate worker; move scheduled tasks out of the web app.

**Done when:** a failing test stops a release, and a switched-off feature refuses requests.

## Step 3: Many agencies, one database
Follow [tenant-isolation.md](../architecture/tenant-isolation.md).
- [ ] 3.1 Agency and membership records.
- [ ] 3.2 Add the agency ID to every record type; a query without an agency fails.
- [ ] 3.3 Update every active screen's server code, files and background jobs.
- [ ] 3.4 Move current data into agency number 1 and compare totals.
- [ ] 3.5 Two-agency test over every active endpoint and job.
- [ ] 3.6 Indexes starting with the agency ID; page every list; limits per agency.

**Done when:** agency A cannot see or change anything of agency B. **No second real agency before this.**

A switched-off feature gets its own isolation work and tests when it is turned on in Part 2.

## Step 4: Sign in, signup, team
- [ ] 4.1 Mobile number and WhatsApp code login; agency name for new users.
- [ ] 4.2 Sessions, number change and recovery; authenticator app for platform admin.
- [ ] 4.3 Invite team members; roles and "own / all" visibility.

**Done when:** a new agency signs up and invites a colleague without your help.

Remove password login only after Meta approves the code template and codes arrive reliably.

## Step 5: Make and share itineraries
The heart of the product. See [quick-create-and-ux.md](../product/quick-create-and-ux.md).
- [ ] 5.1 Customers: list, history, notes, follow-up date.
- [ ] 5.2 Agency branding: logo, colours, contact, terms.
- [ ] 5.3 Picture library on S3: your upload screen, place search; own uploads for paid plans.
- [ ] 5.4 Starter itineraries and "Save as template".
- [ ] 5.5 Three-screen quick create with typed price and autosave. The current detailed builder stays for advanced editing.
- [ ] 5.6 Share page (already live as a React page at `/p/{token}`; make it server-rendered so WhatsApp link previews show the title and cover picture) with an expiring, cancellable link and a **Download PDF** (browser print) button; remove Puppeteer ([documents-and-sharing.md](../architecture/documents-and-sharing.md)).
- [ ] 5.7 Simple menu: Home, Itineraries, Customers, Settings.

**Done when:** a test agency creates and shares an itinerary on a phone in under 3 minutes.

## Step 6: Send from your WhatsApp
- [ ] 6.1 Shared number, approved templates, delivery status, STOP.
- [ ] 6.2 Monthly and daily limits.
- [ ] 6.3 Agency check before first send; blocked names; pause one agency or all.
- [ ] 6.4 "Report this" on the share page.

**Done when:** an unchecked agency cannot send, and both pause switches work.

If Meta approval is late, launch with "Copy link" only for itineraries. Login codes still need approval.

## Step 7: Plans and your admin screens
- [ ] 7.1 Free, Individual and Enterprise with limits checked on the server.
- [ ] 7.2 Admin: agencies, set plan and days, change limits, suspend, history.
- [ ] 7.3 Admin: approve agencies, pictures, starter itineraries, messaging health.

**Payment at this stage:** collect it yourself (bank transfer or payment link) and set the plan and days by hand.

**Done when:** limits stop at the right number and you can run the business from the admin screens.

## Step 8: Test, closed beta, launch
- [ ] 8.1 Backups and a restore test; monitoring and alerts.
- [ ] 8.2 Security test aimed at cross-agency access; load test with 200 agencies ([scaling.md](../architecture/scaling.md) §5).
- [ ] 8.3 Website, terms, privacy and refund pages.
- [ ] 8.4 Watch 5 agency staff use it; fix where they stop.
- [ ] 8.5 Beta with 5–10 agencies for 4 weeks, then open signup.

Go through [production-launch-checklist.md](production-launch-checklist.md) for the parts you are launching.

---

# Part 2: Large features, added one at a time

Release each separately. Build in this order unless customers ask for something else. Each one includes its server permissions, plan switch, agency isolation tests and screens. **Advertise it only after it ships.**

| # | Feature | Weeks | Needs | Until then |
|---|---|---|---|---|
| A1 | Razorpay quarterly auto-pay, retries, GST invoices | 3–4 | Razorpay verification | You set plans by hand |
| A2 | Bookings, payments, tax invoice; fix B6, B9, B13; cancel and refund | 2–3 | Accountant review | Agency tracks bookings outside |
| A3 | Agency's own WhatsApp for sending: WAAgent first, then Meta | 2 | Provider answers | Your number or copy link |
| A4 | Agency's own email | 1 | | Your email service |
| A5 | Voice create | 1–2 | Step 5 | Type three fields |
| A6 | Website and Facebook leads per agency | 2 | Meta app review (apply early) | Add customers by hand |
| A7 | WhatsApp team inbox and WhatsApp leads | 2–3 | A3 | Agency uses its own phone |
| A8 | Bulk campaigns with consent and limits | 1–2 | A7 | None |
| A9 | AI chatbot and MCP access | 2–3 | A7 for chatbot; decide who pays for AI | Staff reply |
| A10 | Automatic pricing on the server and rebuilt detailed builder | 4–5 | Price tests from 2.3 | Typed price and current builder |
| A11 | Reports, support tickets, custom domain, "Connect with Meta" button | Later | | |

A1–A10 add about **20–27 weeks**, so everything together is about **48–58 weeks**. That is longer than the 37–47 weeks in the roadmap, mainly because each feature here is tested and released on its own. Plan with the higher figure.

## Rules for every step

1. The software on the test server works at the end of every week.
2. Nothing is live without its permission check and agency isolation test.
3. A feature that is not finished stays switched off.
4. Never test with live customer data or live keys.
