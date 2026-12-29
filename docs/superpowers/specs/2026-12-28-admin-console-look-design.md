# The admin console's look

The operator asked for the console to follow the "Lamplit admin dashboard" design (a Claude design artifact: seven
1440-wide screens, Overview, Homes, Review a home, Bookings, Calendar, Payouts and Inbox). The console's content and
behaviour stay; its look, layout and the Overview's story change to the design's.

## Goals

- The design's visual system everywhere: Be Vietnam Pro (Hanken Grotesk for figures in tables), the ink `#0E2A30`,
  brand red `#D4352A`, lamp yellow `#FFC45E` palette, a white page 1344 px wide at most, a top header with the brand,
  pill navigation and a search pill, plain KPI rows, sections without card chrome, soft side panels (`#F3F7F6`,
  30 px corners), pill buttons and filters, hairline tables, bar charts whose current period is red.
- The Overview tells the design's story with the site's data: a night hero with one building per city whose windows
  light up for the rooms booked tonight (or the next 7 or 30 nights), this month's figures against the same days of the
  last, the live feed, booking value per month, today's arrivals and the fullest rooms of the next 30 nights.
- Rooms as the design's photo grid, each card with its next 30 nights as ticks, and a table view.

## Non-goals

- The design's write actions (approve, refund, cancel, message) and its Calendar, Inbox and Payouts screens: the
  console only reads, and the site has no cases or payout runs.
- A dark theme: the design has one light theme, so the console's dark mode goes. (Superseded 2026-12-29: see Dark theme below.)

## Mapping

| Design | Console |
|---|---|
| Header: brand, pill nav, search, account circle | Brand (the design's lit house, "Admin"), the six pages, a search pill that searches the section you're in (bookings, accounts, else rooms), and a dark circle opening the services' lights and Sign out, with a dot for the worst service |
| Overview hero, KPI row, lists, chart, tables | As above; "Waiting on you" becomes "Happening now" (the audit feed) |
| Homes | Rooms: status pills, Pictures/Table toggle, cards with night ticks |
| Review a home | Room: back link, photo with thumbnails, description, next 30 nights, income, bookings; facts and history in a side panel |
| Bookings (list, side panel) | Bookings: status pills with counts and the table; Booking: the side panel's card (photo, steps, price) beside the timeline |
| Payouts (summary card, split bar, "last eight runs") | Income: gross in a summary card with host earnings and platform fees as a split bar, KPIs, gross per bucket with the latest red, top rooms with photos |
| Inbox (avatars) | Accounts and Account: initials in pastel circles |

Activity keeps its feed; its chart (activity per day) moves there from the Overview.

## Data

Two reads join the API's admin endpoints (Bookings module, admin key, admin OpenAPI document):

- `GET /api/admin/stays?from&to` (calendar dates): every confirmed stay that has a night in `[from, to)`, as
  `{ listingId, checkIn, checkOut }`, unpaged; the range is at most 92 nights. The console counts nights per room and
  city from it.
- `GET /api/admin/bookings?checkIn=` (a calendar date): today's arrivals.

The console reads all listed rooms for the hero's cities (pages of 100).

## Rulings

- No dark mode (the design has none). (Superseded 2026-12-29: see Dark theme below.)
- Charts are the design's HTML bars; Recharts goes.
- The hero compares nothing ("Last Sunday it was 74%"): the rooms listed a week ago aren't known.
- "Average night" is gross over nights; "Cancelled bookings" is cancelled over confirmed and cancelled, both in the
  period.

## Dark theme (2026-12-29)

The operator asked for a dark mode, and for it to be the default.

- Dark unless light was picked: two choices, Dark and Light, in the round menu (no System: following the OS would show light-OS users light by default, against the ask). The choice lives in localStorage (`admin-theme`); `index.html` applies it before the first paint.
- Each token is a `light-dark()` pair; `color-scheme` on `<html>` picks the side (dark, or light under `data-theme="light"`). The dark side is drawn from the night over the cities: teal-black surfaces that grow lighter as they rise, star-white ink, fog for muted text, lighter teals and reds for text and focus.
- The night scene (sky, hills, ground, windows, lamp light) is the same in both themes, as are the site's red and the text on it (`snow`), the avatars' pastels and the dark text on them and on lamp light (`deep`).
- New tokens: `raised` (the chosen side of a two-way toggle), `snow`, `haze` (the count on an ink pill), `night` (the top of the sky).
- Every text pair passes AA in dark (checked by ratio, then by axe on every page in both themes); the red reaches 3:1 on panels.
