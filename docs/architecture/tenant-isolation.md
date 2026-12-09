# Keeping agencies apart in one shared database

All agencies share one MongoDB database. MongoDB does not separate their rows, so **the application must, on every path**. No design can promise zero leaks; this plan makes a single missed line fail safely and be caught by tests before release. It is a release blocker.

## 1. Where the current code stands

Counted in `backend/src` on 2026-12-08:

| Found | Why it matters with many agencies |
|---|---|
| No `org_id` on any of the 20 model files | Every query returns everyone's data |
| 96 `findById` calls | Any known ID opens any record |
| 51 `populate` calls | A stored wrong reference pulls in another agency's record |
| `ChatSession.userPhone` unique across the system | A traveller who messages two agencies would share one chat history |
| `RateLimit.userPhone`, `User`, `Agent`, `Vehicle`, `Destination`, codes and other unique fields | Agencies block each other, and a "already exists" error reveals another agency's data |
| One `MCP_API_KEY` | One key reads everything |
| 3 aggregations, 1 raw collection call, 1 bulk write | Easy to skip a filter |

Adding agencies to today's code without the changes below **would leak data**.

## 2. Rules

### Who is asking
1. The agency comes only from the session, webhook connection, job record or API token. Never from the request body, URL or a header.
2. No agency known means the query **throws**. It never runs unfiltered.
3. Platform admin access uses a separate, explicit, logged path.

### Database
4. Every tenant record has a required, unchangeable `org_id`; updates that try to set it are rejected.
5. One Mongoose plugin on every tenant model, covering:
   - reads, counts, updates and deletes (`findById` included)
   - `save()` of an already loaded record (set the extra condition, query hooks do not run here)
   - `insertMany` and `bulkWrite` (their own hooks)
   - aggregations: filter first, and inside every `$lookup`, `$unionWith` and `$graphLookup`; ban `$out` and `$merge`
   - ban `estimatedDocumentCount` and raw `db.collection()` (lint rule)
6. Every ID received from the browser is checked to belong to the same agency before it is stored.
7. Every unique index starts with `org_id`.
8. A start-up check fails if a model is neither tenant scoped nor on the short global list (users, sessions, organizations, plans, platform records).

### Global records
9. A person is one user by mobile number across agencies. The name, role and status an agency sees live on its own membership record. Inviting a number never reveals that it is already registered elsewhere.
10. The same traveller in two agencies is two unrelated customer records.

### Outside the database
| Path | Rule |
|---|---|
| Background jobs | Job stores `org_id`; context restored before any query; one agency per job |
| Webhooks | Connection address or Page ID picks the agency; no match creates nothing |
| Shared WhatsApp number | Replies enter no agency inbox |
| In-memory cache | Keys start with `org_id` |
| Files | Under `org/{org_id}/`; itineraries, invoices and chat media use short-lived signed links, not permanent public URLs |
| Document pages | Rendered on the server from that agency's records; no HTML accepted from the browser |
| AI chatbot | Prompt and tools receive only that agency's data; no history shared between agencies |
| MCP | Token per agency and user, with that user's permissions |
| Public share page | Long random token for one quotation, revocable, only customer-safe fields |
| Exports and search | Go through the same filtered queries |
| Logs and error messages | No customer data or keys; errors never describe another agency's record |
| Wrong-agency request | Answer 404, the same as "does not exist" |

### Access to the database itself
- Separate databases for development, testing and live. Never test on live data.
- Live database user limited to this database; network access limited to your server.
- Passwords and keys only in server settings, never in example files or Git.
- Backups encrypted and restore access limited; restoring one agency must not touch others.
- Agency WhatsApp and email keys encrypted with a key kept outside the database.

## 3. Proof, not promises

- **Two-agency test:** seed agencies A and B with similar data; call every endpoint, job, webhook and MCP tool as A using B's IDs. Expect 404 or empty, and B unchanged.
- The test lists routes automatically, so a **new route without a test fails the build**.
- Direct tests for the plugin: each query type, `save`, `populate`, aggregation, bulk write, and no context.
- Outside penetration test aimed at cross-agency access before launch.
- Live alert whenever the "no agency context" error occurs.

## 4. Order

Phase 0: change exposed passwords, close the open security findings. Phase 2: plugin, indexes, tests, migration; **no second agency is added until the two-agency test passes**. Every later feature adds its own cases.

Large or sensitive agencies can later be moved to their own database; `org_id` makes that possible.
