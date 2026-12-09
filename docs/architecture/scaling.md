# Scaling plan: 50–100 agencies

Plans only. Build for **100 agencies**, load test at **200**, and keep the design able to grow to the 500 in [feature-requirements.md](../product/feature-requirements.md). Nothing here has been load tested yet.

## 1. Expected load at 100 agencies

Upper estimates, assuming every agency is on the Individual plan and uses its full limit.

| Item | Estimate |
|---|---|
| Team members | up to 1,000 |
| People using it at the same time | assume 300 |
| New itineraries | 10,000 a month, about 330 a day |
| Messages on your WhatsApp | 50,000 a month, about 1,700 a day, plus login codes |

This is a modest load for the planned design: one app, one background worker, one shared MongoDB. **No Redis, microservices or database per agency are needed.**

## 2. What would break first

| Problem today | Effect with many agencies | Fix | Build step |
|---|---|---|---|
| Puppeteer makes PDFs one at a time inside the app (`puppeteerPdf.service.ts`) | A queue of agencies waits; the app slows | Remove it: share a web page and let the browser save the PDF ([documents-and-sharing.md](documents-and-sharing.md)) | 5 |
| Scheduled tasks run inside the web app (`index.ts`, `inactivityFollowup.service.ts`) | A second server would run them twice and could message customers twice | Move to the worker with one locked job each | 2 |
| Few indexes are defined | Lists get slower as records pile up | Indexes starting with the agency ID, matched to each list and search | 3 |
| Meta allows a new account 250 different people a day | Your shared number stops partway through the day | Business verification early; watch usage; move heavy senders to their own number (A3) | 0, 6 |
| Inbox loads every lead; each chat is one growing record; campaigns run in memory, one at a time (B22) | Slow inbox, one agency's campaign blocks all others | Separate message records; queued campaigns taking turns between agencies | A7, A8 |

## 3. Build rules

- The app keeps nothing important in its own memory or disk, so a second copy can be added at any time.
- Every list is paged, with a maximum page size.
- Slow work (email, WhatsApp, imports, picture resizing) goes to the worker.
- Pictures are served from S3 through a CDN, not through the app.
- Limits per agency on requests and sends, so one agency cannot slow the rest.
- Queued jobs take turns between agencies.
- Retried jobs and repeated webhooks must not send or charge twice.

## 4. Starting servers

Suggestions to confirm with the load test, not measured sizes.

| Part | Start with | Add more when |
|---|---|---|
| App | 1 server, 2 CPU, 4 GB | CPU stays above 60%, or you need it to survive a server failure |
| Worker | 1 separate server, 2 CPU, 4 GB | Messages or other jobs wait more than 30 seconds |
| Database | Managed MongoDB, dedicated tier with point-in-time backup (such as Atlas M10) | Slow queries remain after indexing, or CPU or memory stays high |
| Files | S3 with a CDN | Grows by itself |

One app server means a short outage if it fails. Run two if agencies cannot accept that.

## 5. Load test before launch (step 8)

Test data: 200 agencies and one year of records. Pass when:

- 300 people working at once, 95% of list screens answer within 0.5 seconds;
- 300 share pages opened together each load within 2 seconds;
- one agency flooding requests does not slow the others;
- restarting the app or worker loses no job and sends nothing twice;
- adding a second app server needs no code change.

## 6. Watch after launch

Alerts for: errors, slow screens, job waiting time, database load, storage, daily WhatsApp use against Meta's limit, and spending on messages and AI.

## 7. Cost to price in

You pay for messages sent from your number. At the full limit that is up to 50,000 a month, plus login codes. Check Meta's or WAAgent's current rates before setting the Agency price and message limit.
