# The admin console's look: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** The admin console (`admin/web`) follows the "Lamplit admin dashboard" design, with two new admin reads for
stays and arrivals.

**Architecture:** One token set in `src/index.css` (Tailwind 4 `@theme`), shared components restyled in place, the
charts rebuilt as HTML bars, pages recomposed per the spec's mapping. The API gains `GET /api/admin/stays` and a
`checkIn` filter on `GET /api/admin/bookings` in the Bookings module.

**Tech Stack:** React 19, Vite 8, Tailwind 4, TanStack Router and Query, zod/orval, Vitest + Testing Library,
Playwright + axe; ASP.NET Core (.NET 11) minimal APIs, EF Core, xUnit v3 with Testcontainers.

**Spec:** `docs/superpowers/specs/2026-12-28-admin-console-look-design.md`

## Global Constraints

- Colours: ink `#0E2A30`, secondary text `#46606A`, axis text `#5B737B`, hairline `#E1E9E8`, control border `#D3DEDD`,
  soft `#EDF2F1`, panel `#F3F7F6`, row hover `#F5F8F7`, secondary button `#E3EBEA`, brand `#D4352A` (hover `#C22E22`),
  destructive text `#A3261C`, teal `#1F7A7A` (focus ring 3 px, offset 3 px), positive text `#1B6B6B`, bars `#5FA09D`
  (active `#145C5E`), lamp `#FFC45E`, booked tick `#F0A02F`, free tick `#DDE5E4`, night `#0E2A30 → #154650 → #2F686A`,
  ground `#0A2025`, window off `#143B43`, text on night `#C6DAD9`.
- Type: Be Vietnam Pro 400–700 (15 px body, 1.5 line height); Hanken Grotesk for tabular figures in tables. h1
  `clamp(32px, 3.1vw, 44px)` 600, -0.035em; section h2 24 px 600, -0.025em; KPI figures 34 px 600; subtitles 17 px.
- Layout: page padding `0 clamp(16px, 3.4vw, 48px) 72px`, content at most 1344 px; controls 44 px tall, pills fully
  rounded; side panels 30 px corners; photos 18–22 px corners; the hero 32 px.
- Sentence case, no all-caps labels; tabular figures only in tables and axes; `Readonly<...>` props; no nested
  ternaries; `onClick={() => void fn()}` for async handlers; Sonar at zero issues.
- Every role and name the current tests use stays unless a task says otherwise.

## Review Focus

- A room with no photos, no reviews or no description: the card, the room page and the hero don't break or show "NaN".
- No listed rooms, no stays, no arrivals, an empty income month: each section says so in words.
- A stay that starts before the span or ends after it counts only its nights inside the span.
- The header search on a detail page searches that section's list, and typing never loses focus on navigation.
- Phones (Pixel 7): the nav scrolls sideways under the header; tables scroll inside their section; axe finds nothing.

---

### Task 1: Stays and arrivals in the admin API

**Files:**
- Create: `backend/src/Modules/Bookings/Airbnb.Modules.Bookings/Features/AdminStays/AdminStays.Endpoint.cs`, `AdminStays.Request.cs`
- Modify: `.../Features/AdminBookings/AdminBookings.Request.cs`, `AdminBookings.Handler.cs`, `BookingsModule.cs`
- Test: `backend/tests/Airbnb.Api.Tests/Admin/AdminStaysTests.cs`, `AdminBookingsTests.cs`
- Regenerate: `admin/web/src/api/api.openapi.json` (by `AdminContractTests`), `admin/web/src/api/generated` (`npm run api:generate`)

**Interfaces:**
- Produces: `GET /api/admin/stays?from=YYYY-MM-DD&to=YYYY-MM-DD` → `ApiResponse<IReadOnlyList<AdminStayDto>>`,
  `AdminStayDto(string ListingId, DateOnly CheckIn, DateOnly CheckOut)`, confirmed only, ordered by listing then
  check-in; 400 "from must be before to" and "The range is at most 92 nights". `checkIn` (DateOnly) on the bookings list.

- [ ] Tests first: `A_confirmed_stay_shows_in_ranges_it_has_a_night_in` (a 2-night stay from `d`: in `[d+1, d+2)`, not
  in `[d+2, d+3)`), `A_cancelled_stay_does_not_show`, `Refused_ranges` (`from=to`, 93 nights), and
  `Filters_by_check_in_day` in AdminBookingsTests (`checkIn=d` → the booking, `checkIn=d+1` → none). Watch them fail.
- [ ] Implement; run `dotnet test --project backend/tests/Airbnb.Api.Tests -- --filter-class "*Admin*"`; the contract
  test rewrites `api.openapi.json`; `npm run api:generate`; commit `feat(api): the console's stays and arrivals`.

### Task 2: Tokens, fonts, brand, no dark mode

**Files:** `admin/web/src/index.css`, `src/main.tsx`, `index.html`, `public/favicon.svg`, `package.json`,
`src/components/BrandMark.tsx`; delete `ThemeSwitch.tsx` and its test.

- [ ] Replace the `@theme` with the spec's palette (single values), Be Vietnam Pro and Hanken Grotesk from
  `@fontsource/be-vietnam-pro` and `@fontsource-variable/hanken-grotesk` (instrument-sans goes), focus ring and link
  colours as base styles, the type scale above. `BrandMark` draws the design's house (red, a lit yellow window).
- [ ] Remove the theme script and `color-scheme` dark from `index.html`; the favicon becomes the house.
- [ ] Commit `feat(admin-web): the design's tokens, fonts and brand`.

### Task 3: The header

**Files:** `src/components/Layout.tsx`, `HeaderSearch.tsx`, `SessionMenu.tsx`, `ServiceLights.tsx`; test `Layout.test.tsx`.

**Interfaces:** `searchTarget(pathname): "/rooms" | "/bookings" | "/accounts"` (bookings and accounts by prefix, else rooms).

- [ ] Tests first: the nav "Pages" lists the six pages with `aria-current` on the open one; on `/bookings/bk_1` the
  search is "Search bookings" and typing goes to `/bookings?search=…`; on `/` it is "Search rooms" and goes to
  `/rooms?search=…`; the session menu button lists each service with its word and signs out.
- [ ] Header: brand left, pill nav centre (current: soft pill with an amber marker), search pill and dark circle right;
  under 900 px the nav takes its own row and scrolls sideways. The menu is a `popover` with the services and Sign out;
  the circle carries a dot in the worst service's colour, its word in the label.
- [ ] Commit `feat(admin-web): the design's header`.

### Task 4: Shared pieces

**Files:** `PageHeader`, `Panel`, `Table`, `PagedTable`, `Pager`, `Select`, `FilterPills` (new), `StatusBadge`,
`Kpis` (replaces `KpiStrip` and `Sparkline`), `LoadError`, `Missing`, `RouteError`, `Avatar` (new), `NightTicks`
(new), `lib/dates.ts` (new: `calendarDate`, `addDays`), `lib/occupancy.ts` (new).

**Interfaces:**
- `Kpis({ label, items: { label, value, note? }[], refreshing? })`: figures named by their labels.
- `FilterPills({ label, items: { label, count?, search, current }[] })`: links in a nav named `label`.
- `nightsBooked(stays, from: string, count: number): boolean[]`; `staysByListing(stays): Map<string, Stay[]>`.

- [ ] Tests first for `lib/occupancy` (a stay before, across and after the span; two stays in a row) and `lib/dates`.
- [ ] Restyle the rest in place; commit `feat(admin-web): the design's shared pieces`.

### Task 5: Charts as the design's bars

**Files:** `src/components/ColumnChart.tsx` (new), `ChartPanel.tsx`; delete `StackedColumns.tsx`; drop `recharts` and
`react-is`.

**Interfaces:** `ColumnChart({ columns: { key, label, values: number[] }[], series: { name, color }[], format,
highlight?: number, readout: (i) => string })`; each column a button named by its readout; hovering or focusing one
shows its total above it and its readout over the chart.

- [ ] Tests first (in the pages' tests): the readout follows the focused column; "View as table" shows the numbers.
- [ ] Commit `feat(admin-web): charts as the design's bars`.

### Task 6: Overview

**Files:** `src/pages/Overview.tsx`, `src/components/Skyline.tsx` (new), `src/api/admin.ts` (`staysQuery`,
`listedRoomsQuery`, `checkIn` and `limit` params), `src/router.tsx` (no range on `/`); tests `Overview.test.tsx`,
fixtures `stays.json`.

- [ ] Tests first: the hero's headline counts tonight's lit rooms ("1 room has a light on tonight", "That is 50% of 2
  listed rooms"), the 7-night span asks `from`/`to` 7 days apart; the KPIs read this month against the same days of the
  last; happening now shows 8 entries; the booking value chart's readout names the month; arriving today asks
  `checkIn=<today>&status=confirmed`; the fullest rooms show "N of 30 nights booked".
- [ ] Commit `feat(admin-web): the overview as the design's`.

### Task 7: Activity

- [ ] Tests first: the activity-per-day table moves here (31 rows, last "27 Dec", 4, 19, 3); category pills keep
  `aria-current`. Feed rows restyled. Commit `feat(admin-web): activity in the design's look`.

### Task 8: Rooms and Room

- [ ] Tests first: cards show photo, title, city, "$240 a night", rating, "N of 30 nights booked", "Unlisted" on an
  unlisted room; the Table view (`?view=table`) keeps the old row assertions; status pills filter through the URL; the
  room page keeps Facts, Income, Bookings, History and "Open on the site", and its thumbnails switch the photo.
- [ ] Commit `feat(admin-web): rooms as the design's homes`.

### Task 9: Bookings and Booking

- [ ] Tests first: status pills carry counts (limit=1 reads); rows show "2 guests, 3 nights"; the booking page shows the
  steps (Booked, Confirmed, Checks in, Checks out), "$240 for 3 nights", Host receives, and keeps Guest, Room, Timeline.
- [ ] Commit `feat(admin-web): bookings in the design's look`.

### Task 10: Income

- [ ] Tests first: the summary card's figure and the split bar's two parts (Host earnings, Platform fees) with their
  changes; KPIs; the chart's table; top rooms link to their rooms. Commit `feat(admin-web): income as the design's
  payouts`.

### Task 11: Accounts, Account, sign-in and errors

- [ ] Tests keep their assertions; avatars with initials. Commit `feat(admin-web): accounts and sign-in in the design's
  look`.

### Task 12: End to end, review and docs

- [ ] e2e: the fake upstream answers `/api/admin/stays` (stays around today) and `checkIn`; `console.spec.ts` follows
  the new pages; `a11y.spec.ts` checks the light theme only. Screenshots compared with the design.
- [ ] Sonar scan at zero; `admin/CLAUDE.md`, `backend/CLAUDE.md` name the new reads. Commit `docs: the console's look`.
