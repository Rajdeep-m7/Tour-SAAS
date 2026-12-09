# Security Audit

Audit of the current code, 2026-12-08. Based on reading only; no live system was tested. Verify each item on staging.

## 1. Findings

### Critical (fix before anything else)

| ID | Status | Issue | Impact | Fix |
|---|---|---|---|---|
| S22 | New | `verify-otp` has no attempt limit (6 digits, 5 minutes). `send-otp` is unlimited and says whether an account exists | Account takeover by guessing; WhatsApp cost and spam | Lock after 5 tries, limit sending per account and IP, secure random, store a hash, same reply for unknown accounts |
| S4 | Open | `role.routes.ts` checks login only: any user can create or edit roles | Full privilege escalation | Require a roles permission; block editing own and system roles |
| S23 | New | `/api/whatsapp` templates, upload, send, bulk, campaign and lead-list routes check login only | Any staff member can message any number from the company's account and export all leads' phones and emails; number ban | Add permissions to every route; scope the lead list; require consent for bulk |

### High

| ID | Status | Issue | Fix |
|---|---|---|---|
| S2 | Partly | Email now needs login, but any user with itinerary *read* can send any recipient, subject and HTML | Build the email on the server from the itinerary; require edit permission |
| S3 | Partly | Caller-supplied HTML is rendered by headless Chrome with sandbox off (now needs edit permission) | Server templates only; block outbound requests; sandbox |
| S5 | Partly | Anyone with Users edit can reset any password, including a super admin's. Administrators rank equal to super admins | One role source (`role_id`); never act on a user of equal or higher rank |
| S7 | Partly | Lead update, notes and delete are not limited to the assignee | One scope rule on every query |
| S8 | Open | Itinerary, booking and lead updates write `req.body` | Allow-list schemas; money computed on the server |
| S9 | Open | Facebook lead webhook: a wrong signature is only logged and a missing one is accepted. Both webhooks have a verify token written in code | Reject on mismatch using the raw body; no fallback token |
| S10 | Open | No rate limit on login, public lead forms, email or PDF | Limits per IP, account and agency, stored in MongoDB |
| S11 | Partly | Dashboard still shows revenue and dues with customer phones to every user | Permission-check each widget |
| S24 | New | WhatsApp itinerary send accepts any phone number and any document URL with *read* permission | Use only the stored PDF and the lead's number; require edit |
| S25 | New | Inbox is not limited to the assignee: anyone with Leads read sees all chats, and delete permission removes them | Scope by assignee; keep chat history |

### Medium

| ID | Status | Issue | Fix |
|---|---|---|---|
| S6 | Partly | Built-in JWT secret is used whenever `NODE_ENV` is not `production` | Require the secret always |
| S12 | Partly | CORS allows any origin unless `NODE_ENV=production` | Strict list in every environment |
| S13 | Open | CSRF defence relies on `SameSite=Lax` only | Origin check and token |
| S14 | Open | Search text goes into regular expressions unescaped | Escape and cap length |
| S15 | Open | Uploads trust the client's file type; WhatsApp upload accepts any file; documents are public links | Check content, allow-list, signed links |
| S16 | Open | Passwords can be 4 characters; no lockout or MFA; logout cannot revoke | Stronger rules, revocable sessions, MFA for owners |
| S17 | Open | Internal error messages returned to clients | Generic message with request ID |
| S18 | Open | Lead details and webhook payloads written to logs | Redact |
| S19 | Open | No security headers | helmet, CSP, HSTS |
| S26 | New | WhatsApp signature check is skipped for unsigned requests in development or when `BYPASS_WEBHOOK_SIGNATURE=true` | Remove the bypass; check both settings on the live server |
| S27 | New | MCP: one shared key gives access to all itineraries and package templates, with no per-user identity or audit. Changing the key does not cancel tokens already issued (refresh up to 30 days) | Per-agency, per-user tokens; revocation screen; audit |
| S28 | New | Customer messages and voice notes go to OpenAI or Gemini; the AI can change lead status from what a customer types | Privacy notice and agency opt-in; limit what AI may change |
| S29 | New | Opt-out is not checked by bulk sending | Consent and opt-out list checked before every send |

### Closed or not applicable

| ID | Note |
|---|---|
| S1 | **Fixed.** Itinerary, booking and billing routes require login and permission |
| S20 | No deploy workflows in this copy. Check the Sky Asia server's deploy method separately |
| S21 | Open, now tracked with S5: hidden `reboot_ai` bypass role should become an audited platform admin |

### What is already good

bcrypt hashing; httpOnly cookie; inactive users rejected; most routes permission-checked; WhatsApp webhook verifies the signature on the raw body; MCP sign-in uses PKCE, an exact redirect list, hashed short-lived tokens and has tests; DOMPurify on rendered rich text; AI PDF escapes its content.

## 2. OWASP Top 10 (2021) mapping

| Category | Current state | Planned control |
|---|---|---|
| A01 Broken access control | S4, S5, S7, S11, S23, S25 | Default-deny router, central tenant scoping, permission tests per route |
| A02 Cryptographic failures | S6, S22 | Required secrets, hashed codes, encrypted integration tokens and bank details |
| A03 Injection | S3, S14, S28 | Validation, escaped search, server templates, limits on AI actions |
| A04 Insecure design | Client-computed money and HTML | Server decides price, documents and messages |
| A05 Misconfiguration | S12, S19, S26 | Headers, settings checked at start |
| A06 Vulnerable components | Not audited | `npm audit` in CI |
| A07 Authentication failures | S10, S16, S22 | Limits, sessions, MFA |
| A08 Integrity failures | S9 | Verified webhooks |
| A09 Logging and monitoring | Console only | Structured logs, audit log, alerts |
| A10 SSRF | S3, S24 | No caller HTML or URLs; blocked egress in render worker |

## 3. SaaS security design

**Tenant isolation.** `org_id` comes only from the verified session, never from the request. A Mongoose plugin adds it to every query and insert. A query with no tenant context throws. Platform access uses an explicit, audited scope. Referenced IDs are re-checked against the same agency. Cross-tenant access returns 404.

**Webhooks, bot and MCP.** These have no logged-in user, so each must set the agency before any query: webhook from the connection's number or Page ID, MCP from the token. An event that matches no agency creates nothing.

**Per-agency secrets.** WhatsApp, Facebook, AI and MCP credentials are stored encrypted per agency, never in server settings or sent to the browser.

**Authentication.** WhatsApp one-time code only, no passwords, so fixing S22 is essential: hashed single-use codes, 5 attempts, 5 minutes, limits per phone and IP. Access token 15 minutes; refresh token 30 days, rotated and hashed. Authenticator app for platform admins. Same response whether or not an account exists. Remaining risks: SIM theft and WhatsApp outage. Removing password login closes the password parts of S5 and S16.

**RBAC.** Every route declares a permission, and a test fails if one does not. Order: authenticated → membership active → agency not suspended → plan allows writes → feature enabled → permission → record scope → usage limit.

**Rate limits (starting points).** Login and code checks 5 per 15 minutes per account and IP; code sending 3 per 15 minutes; signup 3 per hour per IP; public lead form 20 per hour plus captcha; email 50 per day on trial; PDF 10 per minute per agency; WhatsApp campaigns capped per agency and by Meta's tier.

**Input validation.** A schema per endpoint, unknown keys rejected, length and array caps.

**Files.** Allow JPEG, PNG, WebP, PDF; verify content; random names under `org/{org_id}/`; private delivery for documents.

**AI.** Agency opt-in, monthly cap, customer text treated as untrusted, no price or booking confirmation by AI, staff takeover always available.

**Razorpay webhooks.** Verify signature, unique event IDs, reconcile daily.

**Audit log.** Append-only: logins, role and user changes, deletes, price overrides, payments, exports, bulk sends, plan changes, impersonation.

**Backup and recovery.** Managed MongoDB with point-in-time recovery; restore drill each quarter; a tested way to restore one agency.

**Export and deletion.** Owner can export all data including chats. Deletion has a 30-day recovery period.

**Privacy.** The Digital Personal Data Protection Act 2023 applies to traveller data and chats. Plan notices, processor terms with agencies (including AI providers), consent for marketing messages, retention and a breach process. Get legal advice.

**Support impersonation.** Time-limited, reason required, visible, audited, read-only by default.
