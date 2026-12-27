# Admin console

## Why

The user asked for "an admin page dashboard to monitor all the activity", "independent with our airbnb app", with a
"modern" UI on "the latest stack for .NET and React", then added "some for manage like view rooms, income ...". They
took the offer to have me dive in, so the calls below are mine unless a line says otherwise.

Today the activity is in the audit trail, readable only in Scalar with the service key; rooms, bookings and income only
through SQL (`notebooks/`) or the database MCP. The person running the marketplace (the user, demoing it to customers)
has no single place to see what is happening right now, whether money is coming in, or what happened to one room,
booking or account.

## Goals

- A separate app, `admin/`: its own ASP.NET Core backend and React single-page app, run by the AppHost beside the site.
- Monitor: a live activity feed from the audit trail, activity per day, and an up/down light for each service.
- View (the user's "manage"): rooms, bookings, income and accounts. Each list searches and filters; each item has a page
  with its history.
- Modern: the newest stable stack (below), a deliberate visual design, light and dark, responsive, accessible.

## Non-goals

- Changing anything: no unlisting, cancelling, refunding or banning. Every call the console makes upstream is a GET.
- Several operators, roles, single sign-on, or a record of what operators read: one operator password.
- The local Kubernetes deploy: the console runs under `aspire run` only, like Umami and k6.
- Push for the live feed: it polls every 5 seconds.
- Money as the payment service saw it (refunds as money moved, disputes): income comes from bookings.
- Listing views, reviews, host profiles, experiences and services.

## Anti-goals

- The site depending on the console, or the console's failure touching the site.
- A key or token in the browser: the browser holds only an HttpOnly session cookie.
- Reading other modules' tables: the console goes through the owners' HTTP APIs.
- The generic admin template: Inter, an indigo primary, four shadowed KPI cards, gradient charts.

## Approaches considered

Where the data comes from:
- **A. The owners' APIs behind a thin backend (chosen).** Read-only admin endpoints in the API's modules (behind an
  admin key) and one aggregate in the audit service; the console's backend signs the operator in, holds the keys and
  forwards GETs. Each module's data stays behind its own API, which `ModuleRulesTests` exists to enforce. Costs a few
  endpoints in three modules and the audit service.
- **B. Read the databases directly with a read-only role.** Fewest changes elsewhere, but the console couples to four
  schemas it doesn't own and breaks silently on their migrations.
- **C. Its own read model, built from events.** The most independent, but queues keep no history (no backfill) and the
  seeded rooms never produced an event, so it can't stand alone.

The live feed: **polling every 5 s (chosen)**, against SSE fed by the console's own queue on `audit-events`: push, but a
broker client, a fan-out and their tests, for events that arrive seconds apart.

Signing in: **one password the AppHost generates, and a cookie (chosen)**, like every other secret here; against
Keycloak (real single sign-on, but it waits for its Start button and is heavy) and ASP.NET Core Identity (accounts the
console doesn't need yet).

## Design

### Shape

```
browser ─▶ admin-web: Vite dev server serving the SPA, proxying /api ─▶ admin: the console's backend (.NET 11)
                                                                         ├─ /api/admin/** ─▶ api /api/admin/**  (X-Admin-Key)
                                                                         ├─ /api/audit/entries[/daily] ─▶ audit /entries[/daily]  (X-Service-Key)
                                                                         └─ /api/services ─▶ each service's /health
```

- `admin/`, beside `frontend/`: `src/Airbnb.Admin` (the backend), `tests/Airbnb.Admin.Tests`, `web/` (the SPA),
  `Airbnb.Admin.slnx`, `CLAUDE.md`. The backend also joins `Airbnb.slnx`.
- The browser talks to one origin: the Vite dev server proxies `/api` to the backend, so the cookie is first-party.

### The API's admin endpoints

- A route group `/api/admin` in `Program.cs`. Each module maps its endpoints into it through a new public method on its
  module class (`MapStaysAdminEndpoints`, `MapBookingsAdminEndpoints`, `MapIdentityAdminEndpoints`).
- `WithGroupName("admin")`: they appear in a second OpenAPI document, `admin` (`/openapi/admin.json`), never in `v1`, so
  the frontend's contract doesn't move. Both documents get the existing schema transformer.
- The admin key: header `X-Admin-Key` = `Admin:Key`, checked by an endpoint filter on the group, in SharedKernel next to
  the envelope. A fixed-time compare; 404 when no key is configured, 401 when wrong, both as envelopes (as
  `POST /api/insights/rebuild` answers today). The AppHost generates `admin-api-key`.
- All GET, all envelopes. Lists are pages (`Paging.ToPageAsync`, `limit` at most 100). `ids` is a comma-separated list
  of at most 100 ids (more is a 400), for the console to name the actors and subjects of the activity feed; the console
  sends `limit=100` with it.

| Endpoint | Module | Query | Answers |
|---|---|---|---|
| `GET /api/admin/listings` | Stays | `search` (title or city, any case), `status` (`listed`/`unlisted`), `hostId`, `ids`, `page`, `limit` | `ListingDto` (as the site's), in catalog order (as search) |
| `GET /api/admin/bookings` | Bookings | `status`, `listingId`, `guestId`, `ids`, `search` (guest name or email, or room title), `page`, `limit` | `AdminBookingDto`, newest first |
| `GET /api/admin/income` | Bookings | `from`, `to` (instants), `timeZone` (IANA, default `UTC`), `interval` (`day`/`week`/`month`), `listingId` | `IncomeReport` |
| `GET /api/admin/accounts` | Identity | `search` (name or email), `ids`, `page`, `limit` | `AdminAccountDto`, newest first |

- `AdminBookingDto`: `id, listingId, listingTitle, hostId, guestId, guestName, guestEmail, checkIn, checkOut, nights,
  adults, children, nightlyPrice, cleaningFee, serviceFee, total, status, createdAt, cancelledAt?`. Flat numbers,
  unlike the site's `BookingDto` (a priced breakdown, and no title), which stays as it is.
- `AdminAccountDto`: `id, name, email, joinedAt, signInMethods` (`password` when the account has one, then each
  connected provider's name).
- `IncomeReport`:
  - `totals`: `grossBookings, serviceFees, confirmedBookings, nights, cancelledBookings`
  - `series`: one row per bucket, zeros included, from the bucket holding `from` to the last one starting before `to`
    (days; weeks from Monday; months from the 1st; all in `timeZone`): `start` (a date), `grossBookings, serviceFees,
    confirmedBookings`
  - `topListings`: up to 10, by gross: `listingId, title, grossBookings, confirmedBookings, nights`
- What counts as income: a booking whose status is `confirmed` now, on the day it was made (`CreatedAt`, in `timeZone`).
  A cancelled booking was refunded in full (the payment service refunds the whole charge), so it doesn't count;
  `cancelledBookings` (in the totals only) counts the bookings cancelled (`CancelledAt`) in the range. Host earnings are gross minus service fees (the console
  works them out).
- `interval` defaults to `day`. Refused: `from` not before `to`, more than 400 days apart, an unknown time zone or
  interval: 400 with the reason.

### The audit service's daily counts

- `GET /entries/daily?from&to&timeZone`: `[{ date, action, count }]`, one row per day (in `timeZone`) and action that
  has entries, at most 400 days. The same service key as `/entries`; the same refusals as the income report.
- The console groups actions by their first word: `account.*` is accounts, `listing.*` rooms, `booking.*` and
  `payment.*` bookings; `account.registered` is the overview's new accounts.

### The console's backend (`admin/src/Airbnb.Admin`, resource `admin`)

- Minimal API on ServiceDefaults, OpenAPI and Scalar in Development (`AsHttpApi`), launch profile `http` on port 5301.
- Settings: `Admin:Password` (required at startup), `Admin:ApiKey`, `Admin:AuditKey`, `Admin:SiteUrl` (for links to
  the site), `Admin:Services` (the names to check).
- **Session.** Cookie authentication: cookie `admin_session`, HttpOnly, SameSite Strict, Secure when the request is,
  8 hours sliding; a 401 instead of a redirect.
  - `POST /api/session` `{ password }`: a fixed-time compare; 204 and the cookie, or 401 "That password isn't right."
    Rate-limited to 10 tries a minute per client address (the address forwarded by a loopback proxy, as the API does);
    429 past it. Sign-ins and failures are logged with the address, never the password.
  - `GET /api/session`: 200 `{ siteUrl }`, or 401. `DELETE /api/session`: 204, the cookie gone.
- **Forwarding** (session required). `GET /api/admin/{**path}` goes to the API's `/api/admin/{path}` with the query and
  `X-Admin-Key`; `GET /api/audit/entries` and `GET /api/audit/entries/daily` go to the audit service with
  `X-Service-Key`. Only the status, the body and its content type come back; no cookie or header goes either way. A path
  with `..` is a 400. An upstream 401 (the keys disagree) becomes a 502, so the console doesn't send the operator to
  sign in again; no answer is a 502 too. HttpClient through service discovery, with ServiceDefaults' resilience.
- **Services.** `GET /api/services` (session required): `[{ name, status, latencyMs }]`, `status` one of `healthy`,
  `unhealthy` (it answered 503) and `down` (no answer in 2 seconds). Each named service's `/health`, all at once, without
  retries. The names: `api`, `audit`, `payments`, `payment-provider`, `notifications`, `chat`, `assistant`.
- The forwarding endpoints stay out of the backend's own OpenAPI document; it lists only the session and services.

### The SPA (`admin/web`, resource `admin-web`)

- **Stack** (the newest stable versions, as Vite's own React template has them): React 19.3, Vite 8 with
  `@vitejs/plugin-react` 6, TypeScript 7.1, oxlint, Tailwind CSS 4.3 (`@tailwindcss/vite`), TanStack Router (routes in
  code, typed search parameters) and TanStack Query 5, Recharts 3, lucide-react, zod 4. Instrument Sans from
  `@fontsource-variable/instrument-sans` (bundled: a Google Fonts outage broke `next build` this week). Vitest 5 with
  Testing Library and jsdom; Playwright for the end-to-end tests. No Radix or shadcn: native `<dialog>` and `<select>`
  cover what the console needs. React Compiler off, as in Vite's template.
- **Contracts.** The API's `admin` document, the audit service's and the backend's own are written into
  `web/src/api/api.openapi.json`, `audit.openapi.json` and `console.openapi.json` by a contract test in each test
  project (as `ApiContractTests` does for the frontend), and orval generates zod schemas from them
  (`npm run api:generate`, into `src/api/generated/{api,audit,console}`; CI checks they're current). Every response is parsed with its schema; a shape the console doesn't know is an error state, not a crash.
- **Data.** TanStack Query; filters live in the URL (typed search parameters). The live feed refetches every 5 s and the
  service lights every 15 s; the rest when the operator returns to the tab. A 401 anywhere sends the operator to sign
  in, and back afterwards. A refetch keeps the previous data at reduced opacity (no skeleton flash); skeleton rows only
  on a first load.
- **Names in the feed.** For a page of entries, the console collects the account ids (actors, and `user` subjects), room
  ids and booking ids, and asks `accounts?ids=`, `listings?ids=` and `bookings?ids=` once each.

Pages (`/sign-in` aside, each behind the session):

| Path | Shows |
|---|---|
| `/` Overview | range presets (7, 30, 90 days); the period's KPI strip (gross bookings, platform fees, confirmed bookings, new accounts), each with its change against the previous period and a sparkline; activity per day; "Happening now" (the 8 newest entries, live); top rooms by gross |
| `/activity` | the feed, newest first, live, grouped by day: category tabs (all, accounts, rooms, bookings), "Load older" (paging back by `before`); live pauses while older pages are open |
| `/rooms`, `/rooms/$id` | search and status filter, a table with photo, title, city, price, rating, status; a room's photos and facts, its income (last 90 days), bookings and history, and a link to its page on the site |
| `/bookings`, `/bookings/$id` | search and status filter, a table with guest, room, stay, guests, total, status, booked; a booking's price, guest, room and timeline (its audit entries, with trace ids) |
| `/income` | range presets (7 days, 30 days, 90 days, 12 months; day, day, week, month buckets); KPI strip (gross bookings as the page's one hero figure, platform fees, host earnings, confirmed bookings, nights, average booking), changes against the previous range; gross per bucket split into host earnings and platform fees; top 10 rooms |
| `/accounts`, `/accounts/$id` | search, a table with name, email, joined, sign-in methods; an account's bookings as a guest, rooms as a host, and activity |

Sentences in the feed (plain language, never log lines): "Maria Silva created an account with Google", "Maria Silva
signed in", "Tom Ito listed a new room, Ocean View Loft", "Tom Ito edited Ocean View Loft: price, photos", "Maria Silva
requested Ocean View Loft for 3 nights, $812", "The booking for Ocean View Loft was confirmed", "... was declined",
"... was released: the card was refused", "Maria Silva cancelled the booking for Ocean View Loft", "The guest was
refunded for Ocean View Loft". An unknown action shows its name. Names link to the account, rooms and bookings to theirs.

### Visual design

The subject is the back office of a home-sharing marketplace: rooms, guests, hosts, nights and money. The operator
opens it to answer "what is happening right now, and is money coming in?", then looks up one thing.

- **Color.** Navy ink on white, with the site's brand pink used for one thing only: what just happened.

  | Token | Light | Dark | Role |
  |---|---|---|---|
  | ink | `#1c2433` | `#e8ecf2` | text, primary buttons, the selected page, focus rings |
  | slate | `#5b6576` | `#98a2b3` | secondary text (5.9:1 on paper; 6.4:1 dark) |
  | paper | `#ffffff` | `#1a1f28` | panels, tables, charts |
  | canvas | `#f5f6f8` | `#12161d` | the page |
  | rule | `#e2e5ea` | `#2a3140` | hairlines |
  | pulse | `#e31c5f` | `#ff5c82` | the live dot and the mark on a new entry: Rausch, deepened to pass 4.5:1 as text |

  Charts take the dataviz reference palette: categorical slots 1 to 3 (light `#257de0 #f47230 #00b894`, dark
  `#338ced #e76624 #00a888`, validated on these papers: on white, slots 2 and 3 sit under 3:1, so every chart has its
  table view). Status is fixed (good `#0aac23`, warning `#fbb315`, serious `#f18a59`, critical `#dc3c3d`), always with
  an icon and a word.
- **Type.** Instrument Sans throughout, numbers included: 12, 13, 14 (body), 16, 20, 28 (KPI values) and 48 px (one hero
  figure per page at most); weights 400, 500 and 600; tabular figures only in table columns and on axes; sentence case,
  no capitals for labels.
- **Layout.** A left rail (232 px): the brand mark and "Admin", the six pages, the service lights, the theme switch
  (system, light, dark) and Sign out. A content column up to 1200 px: the page title, one line saying what the page is
  for, the filter row (date range first), then the content. Panels are paper with a hairline and 12 px corners, without
  shadows; the KPI strip is one panel split by vertical hairlines, not a row of cards. Below 1024 px the rail becomes a
  top bar whose menu opens it in a `<dialog>`; tables scroll inside their panel; the KPI strip wraps to two columns.

```
┌────────────┬────────────────────────────────────────────────────────────────────┐
│ ◆ Admin    │ Overview                                         [ Last 30 days ▾ ]│
│            │ How the marketplace is doing, and what is happening now            │
│ Overview   │ ┌────────────────┬────────────────┬────────────────┬──────────────┐│
│ Activity   │ │ Gross bookings │ Platform fees  │ Confirmed      │ New accounts ││
│ Rooms      │ │ $48,210        │ $5,912         │ 37             │ 112          ││
│ Bookings   │ │ ▲ 12% vs prior │ ▲ 12%          │ ▲ 4            │ ▼ 8%         ││
│ Income     │ │ ▁▂▃▅▂▆▇        │ ▁▂▃▅▂▆▇        │ ▁▂▂▃▅▃▆        │ ▃▂▄▃▂▂▁      ││
│ Accounts   │ └────────────────┴────────────────┴────────────────┴──────────────┘│
│            │ ┌ Happening now ● ─────────────┐ ┌ Activity per day ── [Table] ──┐│
│ Services   │ │ 12:04  MS Maria Silva        │ │ ▆ ▂ ▃ ▅ ▂ ▆ ▇ stacked columns  ││
│ ● api      │ │        requested Ocean View… │ │ ■ Bookings ■ Accounts ■ Rooms  ││
│ ● audit    │ │ 12:03  The booking for … was │ └────────────────────────────────┘│
│ ● payments │ │        confirmed             │ ┌ Top rooms by gross ─ [Table] ──┐│
│ …          │ │ View all activity            │ │ ████████████ Ocean View Loft   ││
│ ◐ Theme    │ └──────────────────────────────┘ │ ███████ Cozy cabin in the pines││
│ Sign out   │                                  └────────────────────────────────┘│
└────────────┴────────────────────────────────────────────────────────────────────┘
```

- **Charts** (the dataviz skill's method). Activity per day: stacked columns, bookings, accounts, rooms in slots 1, 2, 3
  from the baseline up, a legend, the busiest day's total on its cap, a per-column tooltip (values first). Income:
  stacked columns, host earnings (slot 1) under platform fees (slot 2). Top rooms: ranked horizontal bars in slot 1, the
  gross at each bar's end. Columns at most 24 px, 4 px rounded tops, 2 px surface gaps; solid hairline grids; every
  chart has a Table toggle showing the same numbers. KPI tiles: a label, the value (proportional figures, compact past
  10,000), the signed change against the previous period with an arrow (green when up is good, red otherwise), and a
  sparkline in slate with the last point in slot 1. The change is a percentage; against a previous zero, the plain
  difference.
- **Motion.** Only for what changed: a new entry slides 8 px down into the feed and fades in (250 ms), its pulse mark
  fading over 3 seconds; no slide under reduced motion.
- **Principles.** The live feed is the one loud thing; everything else is ink on paper. Numbers lead, labels follow, and
  every figure names its period. Plain sentences, not log lines. Everything links: an actor opens the account, a subject
  opens its room or booking. Hairlines, not shadows.
- **Checked against the generic default** (Inter, an indigo primary, four shadowed KPI cards, a gradient area chart, a
  dark sidebar): Instrument Sans instead; navy ink with the brand pink kept for live events; one ruled KPI strip; the
  live feed at the centre of the overview. Kept: the left rail, because the operator moves between six pages all day.

Sign-in copy: title "Sign in to Admin", field "Password", help "The AppHost generates it: admin-password, among the
parameters in the Aspire dashboard.", button "Sign in", errors "That password isn't right." and "Too many tries. Wait
a minute, then try again."

### AppHost

- Secrets: `admin-password` and `admin-api-key` (`AddGeneratedKey`); the API gets `Admin__Key`.
- Run mode only (`if (!isCluster)`), after notifications:
  - `admin`: `AddDotnetProject` (launch profile `http`), references the API, the audit service and the checked
    services; `Admin__Password`, `Admin__ApiKey`, `Admin__AuditKey` (the audit service key), `Admin__SiteUrl` (the
    frontend's browser URL), `Admin__Services__*`; `AsHttpApi()`.
  - `admin-web`: `AddViteApp("admin-web", "../../../admin/web")` on port 3001 (beside the site's 3000), referencing and
    waiting for `admin`; its dashboard link is "Admin console". `vite.config.ts` proxies `/api` to the backend named in
    `services__admin__http__0`.
- The smoke test signs in to the console with a password it sets, and reads rooms and activity through it.

### Testing

- The API (Testcontainers, `Airbnb.Api.Tests`): each admin endpoint's filters, paging and `ids`; the key (404 without
  one configured, 401 wrong, 200 right); income totals, buckets in a time zone, the refusals; `AdminContractTests`.
- The audit service: daily counts by day in a time zone, the refusals, the key; its contract test.
- The backend (`Airbnb.Admin.Tests`, in memory: upstreams are fakes): sign in, out, wrong password, the rate limit;
  forwarding adds the right key, passes the query, sends no cookie, refuses `..` and other methods, maps upstream 401
  and no answer to 502; services statuses and the 2-second limit; its contract test.
- The SPA (Vitest): the API client's parsing and 401 handling, feed sentences, formatting, each page against stubbed
  answers; the fixtures parse with the generated schemas.
- End to end (Playwright, `admin/web/e2e`): the real backend (`dotnet run`, its service-discovery addresses for `api`
  and `audit` pointed at the fake) and Vite against a fake upstream serving the same fixtures: sign in, the overview, a room, a booking filter, the income range, sign out; axe finds nothing serious at desktop and
  phone sizes.

### Docs, CI and Sonar

- `admin/CLAUDE.md`; the root, backend and audit CLAUDE.md files; an architecture diagram (`docs/architecture`).
- CI: an `admin` job in `.github/workflows/ci.yml` and a step in `ci/local-ci.sh` (lint, types, schemas current, unit
  tests, build, the backend's tests, the end-to-end suite).
- Sonar: the backend in `airbnb-dotnet` (it's in `Airbnb.slnx`); `admin/web` scanned with its coverage like the frontend.

## Left to the builder

- The component breakdown, class names and the copy not given here.
- How the income report buckets in SQL (Npgsql's `AT TIME ZONE` and `date_trunc`, or grouping in .NET).
- Test data in the API's tests (bookings made through `BookingRequests`, accounts through registration).
