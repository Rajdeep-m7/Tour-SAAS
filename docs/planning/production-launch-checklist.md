# Testing, Deployment and Launch Checklist

Current state: no automated tests, no staging, direct deploy on push.

## 1. Testing

### Unit
- [ ] Pricing engine, including season ranges that cross the year end, missing rates, overrides, rounding
- [ ] GST and balance maths (CGST/SGST vs IGST)
- [ ] Entitlement and permission resolution
- [ ] Counters, phone normalisation, date handling in IST
- [ ] Coverage target: 90% for pricing, money, auth, tenancy

### Integration and API
- [ ] Every route: 401 anonymous, 403 wrong role, 400 bad input, happy path
- [ ] A test that fails when a route has no permission declared
- [ ] Quote → booking → payment → void → cancel → refund
- [ ] Transactions roll back on failure
- [ ] Contract check between frontend calls and backend routes (would have caught B6)
- [ ] Playwright journeys: signup, onboarding, build itinerary, share, accept, book, pay

### Multi-tenant isolation (release blocker)
See [tenant-isolation.md](../architecture/tenant-isolation.md).
- [ ] A new route without a two-agency test fails the build
- [ ] save, populate, aggregation and bulk write covered by plugin tests
- [ ] Development and testing never use the live database
- [ ] Two seeded agencies; every endpoint called with the other's IDs returns 404
- [ ] Lists, search, dashboard, reports, exports show only own data
- [ ] Cross-org references rejected on create and update
- [ ] Populate and aggregate paths covered
- [ ] Jobs, emails, share pages, file URLs, caches carry the right tenant
- [ ] Public tokens and form keys cannot reach other records

### WhatsApp, AI and MCP
- [ ] Two agencies with different numbers: no shared chats, leads, templates or reports
- [ ] Unsigned or wrongly signed webhook rejected; no bypass setting in production
- [ ] Repeated delivery creates nothing twice
- [ ] Send, receive, status and share link tested on both Meta Cloud API and WAAgent
- [ ] Agency keys encrypted and never returned to the browser
- [ ] Failing or paused webhook raises an alert
- [ ] Opted-out numbers never receive campaigns
- [ ] AI off by default; never states a price or confirms a booking; cap enforced
- [ ] MCP token reaches only its own agency and can be revoked
- [ ] Login code locks after repeated wrong attempts
- [ ] Login sender separated from shared messaging; backup provider tested
- [ ] Unverified agency cannot send from your number, even by API
- [ ] Daily caps and both stop switches tested
- [ ] Meta business verification done; sending limit covers expected logins and messages
- [ ] Shared-message limit holds under parallel sends
- [ ] Reply to the shared number reaches no agency inbox
- [ ] Lost-number recovery tested
- [ ] Existing backend tests run in CI

### Subscription (admin managed)
- [ ] Razorpay: subscribe, quarterly charge, failed debit, halt, cancel (test mode, then one live charge)
- [ ] Forged or repeated Razorpay webhook changes nothing
- [ ] Free user cannot use non-library pictures, even by calling the API
- [ ] New user sends an itinerary without help
- [ ] Assign, extend, change plan, suspend, reactivate
- [ ] Grace, then back to Free, then recovery after payment
- [ ] Each limit at limit − 1, limit, limit + 1 and under parallel requests
- [ ] Agency users cannot change their own plan or dates
- [ ] Expiry reminders sent once

### Load
- [ ] Seed 500 organizations, one with 50k leads
- [ ] 200 concurrent users, p95 under 500 ms, error rate under 0.5%
- [ ] "Download PDF" tested on Android, iPhone, the WhatsApp browser and desktop
- [ ] Meta webhook and public-form bursts

### Security
- [ ] All items in SECURITY_AUDIT closed or accepted in writing
- [ ] OWASP ASVS Level 1 self-check, ZAP scan on staging
- [ ] Dependency and secret scanning in CI
- [ ] External penetration test with tenant isolation in scope

## 2. Data protection
- [ ] Managed MongoDB, replica set, point-in-time recovery
- [ ] Off-region snapshot copies; file storage backup
- [ ] Restore drill performed and timed (target RTO 4 h, RPO 15 min)
- [ ] Single-tenant restore procedure written and tried
- [ ] Export and deletion flows tested
- [ ] Encryption for integration tokens and bank details; key rotation noted

## 3. Observability
- [ ] Structured JSON logs with request, org and user IDs; PII redacted
- [ ] Central log search, 30-day retention
- [ ] Error tracking (for example Sentry) in API, worker and frontend with source maps
- [ ] Metrics: latency, error rate, CPU, memory, disk, DB connections, queue depth, PDF and email failures
- [ ] Uptime checks on app, API health and share page; health check covers DB and the job worker (today's only returns OK)
- [ ] Alerts with an owner: downtime, error spike, webhook failures, expiry job failure, backup failure
- [ ] Public status page

## 4. CI/CD
- [ ] Pull request: lint, type check, tests, build, dependency scan
- [ ] Merge to main deploys to staging only
- [ ] Production deploy is a manual approval of a tagged build
- [ ] Build once, promote the same artifact; use `npm ci`
- [ ] Actions pinned by SHA; deploy user without broad sudo
- [ ] Replace `pm2 restart all` with a named, zero-downtime reload
- [ ] Smoke test after deploy

## 5. Production environment
- [ ] Separate staging and production data and keys
- [ ] Environment validated at boot; secrets in a secret store; complete `.env.example`
- [ ] TLS, HSTS, firewall; database not publicly reachable
- [ ] Domains and cookies configured; CORS allow-list
- [ ] Email domain SPF, DKIM, DMARC
- [ ] Worker and scheduled jobs running and monitored

## 6. Rollback
- [ ] Keep the last 3 builds; one command to switch back
- [ ] Migrations are backward compatible: add, backfill, switch, remove in a later release
- [ ] Feature flags for risky features, especially server pricing
- [ ] Backup immediately before any data migration
- [x] ~~Tenancy migration~~ Not needed: new database, no migration (decided 2026-12-09). Original: rehearsed twice, maintenance window announced, old database kept read-only 30 days, written go/no-go checks
- [ ] Rollback rehearsed on staging

## 7. Business and legal
- [x] Code ownership: all code is the owner's own; no resale-rights issue (decided 2026-12-09)
- [ ] Existing agency's consent and plan agreed
- [ ] Terms, privacy policy, data processing terms, refund and cancellation policy
- [ ] DPDP obligations reviewed with counsel; breach response plan
- [ ] GST invoicing reviewed by a CA
- [ ] Help centre, support inbox, response targets, incident contacts
- [ ] Beta of 5 to 10 agencies completed with no open critical defects

## Launch gates

| Gate | Required |
|---|---|
| Keep current app online | Phase 0 complete |
| Messaging for new agencies | Meta and WAAgent usage terms confirmed, tests green for both providers |
| Closed beta | Tenancy tests green, backups and restore proven, monitoring live |
| Public launch | Subscription tests green, pen test fixed, legal pages published |
