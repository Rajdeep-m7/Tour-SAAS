# Working demo: build plan

**Goal:** an agency can sign in, build and send an itinerary, track the customer and booking, and a platform admin can manage agencies. Real WhatsApp sending and Razorpay are not part of the demo (codes print in the server console; admin sets plans by hand).

Each slice is finished (API, tests, screens) before the next starts.

| # | Slice | API module | Screens |
|---|---|---|---|
| 1 | Sign-in and app shell | identity, team (done) | Login by mobile code, signup, choose agency, app shell, team list |
| 2 | Agency settings and plan (**done**) | `settings` | Agency profile, branding, GST/bank, my plan |
| 3 | Customers and leads (**done**) | `customers`, `leads` | Customer list and detail, lead pipeline, follow-ups, notes |
| 4 | Catalogue (**done**) | `catalogue` | Destinations, hotels, vehicles, activities |
| 5 | Itineraries (**done**) | `itineraries` | Quick create (3 screens), builder, price, templates |
| 6 | Share and approval (**done**) | in `itineraries`: `/api/share`, `/p/<token>` | Share link page, approve / request changes, PDF by print |
| 7 | Bookings and payments (**done**) | `bookings` | Booking list, detail, payments, due dates |
| 8 | Dashboard (**done**) | reads from the above | Counts, follow-ups today, upcoming tours, revenue |
| 9 | Platform admin (**done**) | `platform` | Agencies, set plan and dates, suspend, audit log. Sign in at `/platform/login` with a number from `PLATFORM_ADMIN_PHONES` and `PLATFORM_ADMIN_PASSWORD` |

Plan limits (Free: 5 itineraries, 1 member) are enforced on the server from slice 5.

Order of work inside a slice: contract (zod) in `packages/contracts`, domain and use cases with fakes, Mongo adapters, routes, HTTP tests, then screens.
