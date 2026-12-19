@AGENTS.md

# Frontend

The Next.js app. Every command runs from `frontend/`, and every path here is relative to it. `@/*` maps to `frontend/` (`@/lib/utils`, `@/components/design-system`).

## Commands

```bash
npm run dev            # Next.js dev server (http://localhost:3000)
npm run build          # production build
npm test               # Vitest unit tests (single run)
npm run test:watch     # Vitest in watch mode
npm run test:coverage  # Vitest with v8 coverage report
npm run e2e            # Playwright E2E tests (starts the dev server, or reuses one on port 3000)
npm run lint           # ESLint
npx vitest run components/design-system/button.test.tsx   # one test file
npm run seed:export    # regenerate the backend's seed data from lib/data (CI runs npm run seed:check)
```

## Stack

- **Next.js 16 App Router** + **React 19** + **TypeScript strict mode**
- **Tailwind CSS v4** with a custom `@theme` block in `app/globals.css`: all design tokens are CSS custom properties there, not `tailwind.config.js`
- **TanStack Query v5** for server state on the client
- **Zod v4** for API response validation
- **Vitest** + **React Testing Library** for unit/component tests; **Playwright** for E2E

## Design tokens

`DESIGN.md` is the source of truth for the visual design; `app/globals.css` encodes every token. Always use these named tokens rather than arbitrary Tailwind values:
- **Colors:** `bg-rausch`, `text-ink`, `bg-canvas`, `border-hairline`, etc.
- **Typography:** CSS component classes `.text-display-xl`, `.text-body-md`, `.text-caption`, etc. (not Tailwind utility classes)
- **Radii:** `rounded-sm` (8px), `rounded-md` (14px), `rounded-full`
- **Shadow:** single tier `shadow-airbnb`
- **Focus ring:** `:focus-visible` draws `--color-focus-ring` (ink); a dark `bg-ink` surface with controls inside takes `focus-ring-inverse`, or their ring vanishes
- **Breakpoints:** `md` 744px, `lg` 1128px, `xl` 1440px (DESIGN.md); width caps `max-w-listing` (1440) and `max-w-editorial` (1280)

## Components

**`components/design-system/`**: tokenized atoms, exported through `components/design-system/index.ts`: `Button`, `TextInput`, `SearchBar`, `TopNav`, `Footer`, `PropertyCard`, `ExperienceCard`, `RatingDisplay`, `DatePickerDay`, `HostCard`, `NewBadge`, `GuestFavoriteBadge`, `SkipLink`, `BrandMark` (the logo loop, drawn for this clone in the spirit of the Bélo; `app/icon.svg` is the tab icon).

**`components/features/<feature>/`**: composed feature components that assemble atoms and connect to data hooks, one folder per feature:
- `catalog/`: `HomeListings` (category filter + property grid), `CategoryStrip`, `PropertyGrid`, `CityLinkGrid`, `ExperienceGrid`/`ExperienceListings`, `ServiceGrid`/`ServiceListings`
- `listing/` (the room page): `ListingGallery` (opens `PhotoLightbox`: full-screen, swipe via scroll-snap, arrows and keys), `ListingOverview` (optional `viewsNote`), `ListingViewBeacon`, `AmenityList`, `ReviewsGrid`, `RoomMap` (maplibre, `ssr: false`, no scroll zoom; `RoomMapCanvas` draws it), and the room page bands in `room-sections.tsx`: `WhereYoullBe`, `ThingsToKnow` (only rules the app enforces), `NearbyExperiences`, `NearbyStays`
- `reservation/`: `ReservationCard`, `ReservationPanel`, `ReservationBar`, `BookingCalendar`, `GuestStepper`, `PriceBreakdownList`
- `bookings/`: `ConfirmBookingButton`, `CancelTripButton`, `RefreshWhilePending` (a pending trip's page re-renders every 3 s for up to 2 minutes, so a settled payment shows without a reload)
- `search-bar/`: `HomeSearchBar`, `StickyHomeSearch`, `MobileSearch` and the destination, date and guest panels
- `search-results/`: `SearchResults`, `SearchResultsList`, `FilterBar`, `FilterPanel`, `ListingMap`, `PriceMarker`
- `auth/`: `AccountMenu`, `AccountLinks`, `LoginForm`, `RegisterForm`, `SocialButtons` (the "or" divider plus Continue with Google/GitHub/SSO), `SsoForm`, `ConnectedAccounts`, `AuthNotice`/`AuthSwitch`, `ProviderIcon`, `MockProviderForm`, `SessionProvider`
- `host/`: `HostListingForm` (with `PhotoUploader` in api mode), `EarningsEstimate`, `HostNav`, `ListingStatusButton`
- `wishlists/`: `SaveToWishlistDialog`, `WishlistHeartsProvider`
- `nav/`: `MobileNav`
- `chat/`: `MessageHostButton`, `InboxList`, `ConversationThread`, `ChatOffNotice`, `useChatConnection`
- `assistant/`: `AssistantChatBox`, `AssistantSlot`
- `notifications/`: `NotificationsProvider`, `NotificationBell`, `BroadcastToast`
- `skeletons/`: loading skeletons

## Data layer (bottom-up)

- `lib/data/`: static mock data arrays (listings, hosts, reviews, cities, experiences, services).
- `lib/repositories/`: repository interfaces + `getRepositories()` (`index.ts`), the `DATA_SOURCE` switch for catalog data.
  - Listings and hosts are combined with host-created listings and host profiles (`combined.ts`).
  - Wishlists, host listings and host profiles are in-memory mocks in both data modes. Bookings are an in-memory mock in mock mode and `http/http-booking-repository.ts` in api mode (forwards the session cookie's token as the bearer).
  - `mock/`: `mock*Repository` implementations over `lib/data` (plus the in-memory wishlist/booking stores).
  - `http/`: `apiFetch` + `createHttpRepositories(API_HTTP)`: the .NET API, Zod-validated.
- `lib/api-routes/`: what route handlers share: `envelope.ts` (`ApiResponse<T>` type + `ok()`/`fail()` helpers), `request.ts`, `trace.ts`, `relay.ts`.
- `app/api/*/route.ts`: `GET /api/{listings,experiences,services}` call `getRepositories()`.
- `lib/api-client/`: `fetch*` functions + Zod schemas validating the envelope.
- `lib/hooks/`: TanStack Query wrappers (`useListings`, …).
- `lib/auth/`: `session.ts` (session cookie: the gateway token), `gateway.ts` (`getAuthGateway`: `mock-gateway.ts` / `http-gateway.ts`), `client-ip.ts`, `get-session.ts` (server: `getSession`/`requireSession`/`getSessionToken`), `next-path.ts`, `oauth-flow.ts` (the `oauth_flow` cookie), `oauth-errors.ts` (callback error codes → fixed text), `mock-external.ts` (mock mode's providers, flows and connections), `sign-in-options.ts`.
- `app/api/auth|wishlists|bookings/`: session-guarded route handlers (401 envelope without a session); `auth/oauth/start` (POST), `auth/callback/[provider]` (GET, a 303), `auth/connections/[provider]` (DELETE).
- `lib/host/`: host listing options (cities, photo gallery, amenities), `hostListingInputSchema`, listing-input helpers.
- `lib/search/match-listing.ts`: `matchesFilters`, the one set of search filter rules (seed and host listings).

How it fits together:
- `DATA_SOURCE=mock|api` (server-only, default `mock`; `api` needs `API_HTTP`) selects the implementations. Server code gets data only through `getRepositories()`; ESLint forbids importing `repositories/mock/*` outside `lib/repositories/`. `lib/data-source.ts` (`dataSource()`) is the one `DATA_SOURCE` parser.
- `lib/repositories/index.ts` and `lib/auth/gateway.ts` import `server-only` (aliased to an empty module in Vitest).
- Server components (detail pages, the homepage's cities) call `getRepositories()` directly; client components fetch the Next `/api/*` route handlers, which call it too.
- **Errors and traces:** every `app/api/**/route.ts` export is wrapped in `withErrorEnvelope` (`lib/api-routes/request.ts`), which also runs each request in a trace of its own (`lib/api-routes/trace.ts`, AsyncLocalStorage).
  - The response's `x-trace-id` header and the envelope's `traceId` (`ok()`/`fail()`) name it.
  - Every call to a backend service passes it on as a W3C `traceparent` (`traceHeaders()`; keep adding it to new backend fetches), so the id finds the API's and the services' spans in the Aspire dashboard's Traces.
  - Under `aspire run`, `instrumentation.ts` starts OpenTelemetry's `NodeSDK` (configured by the `OTEL_*` variables Aspire sets): Next's spans go to the dashboard, the trace id is Next's own, and page renders pass theirs on too. Without them (`npm run dev`, tests) nothing is exported and `trace.ts` makes the id up.
  - Log server errors with `logError(message, error)` (`lib/observability/log.ts`), not `console.error`: it also sends them to the dashboard's Structured logs. `onRequestError` does that for failed page renders, with the code the error page shows.
  - `app/error.tsx` replaces a page that failed to render, `app/global-error.tsx` the root layout, `app/not-found.tsx` unknown addresses.
  - Browser errors (`instrumentation-client.ts` and the error pages, through `reportError`) are posted to `/api/client-errors`, which logs them: at most 10 a visit and 60 a minute, no query strings.
- `lib/api-routes/relay.ts` (`relayToApi`) forwards to the backend with the browser IP and, unless `session: false`, the session's bearer.

## Sessions and data ownership

- Auth goes through `getAuthGateway()` (`lib/auth/gateway.ts`): mock accounts in mock mode (any valid email/password logs in), the backend Identity module in api mode. Either way an httpOnly `session` cookie holds the gateway's token. In api mode a backend outage while reading a session reads as logged out.
- `lib/auth/client-ip.ts` forwards the LAST `x-forwarded-for` entry as the browser IP (assumes a proxy in front of Next appends it). Add `forwardedFor()` to every new call to the API: without it all visitors share one rate limit.
- Wishlists are frontend in-memory mocks in both `DATA_SOURCE` modes; bookings are too in mock mode, but the backend Bookings module serves them in api mode.
- Client code reads the session and wishlist hearts from `SessionProvider` / `WishlistHeartsProvider` (in `app/providers.tsx`) via `useSessionState()` / `useWishlistHearts()`, which return null outside the providers.

## Google, GitHub and enterprise SSO

Spec: `docs/superpowers/specs/2026-10-15-oauth-sso-design.md`. The backend Identity module runs the OAuth flow; Next only relays it.
- `POST /api/auth/oauth/start` (JSON; `provider: "sso"` + `email` picks the SSO connection by domain; `link: true` connects a provider to the signed-in account) returns the provider URL and sets the httpOnly `oauth_flow` cookie (the backend flow id, `next`, intent; `Path=/api/auth`, 10 minutes).
- Providers return to `/api/auth/callback/[provider]`, which sets the session or redirects to `/account/security?connected=…`. Failures redirect with `?error=<code>&provider=<key>`, and pages show fixed text per code (`lib/auth/oauth-errors.ts`), never a message from the URL.
- Mock mode plays every provider with the `/auth/mock-provider` page (404 in api mode) and an "Acme Corp" SSO connection for `acme.test`.
- Full-page navigations to a provider go through `navigateTo` (`lib/navigation.ts`) so component tests can mock it.

## Hosting

Hosting is a mock too: any logged-in user can create listings (`/host/listings/new`).
- Host listings (`hl-` ids, `hostId` = the user id) join `findAll` (only when listed) and `findById` through `combineListings`.
- Photos come from `PHOTO_OPTIONS` (next/image only allows configured hosts) or, in api mode, are uploads stored as `/api/photos/<id>` (`lib/host/uploaded-photos.ts`):
  - `PhotoUploader` posts to `/api/host/photos` and polls `/api/host/photos/[id]`; `/api/photos/[id]` proxies the processed image.
  - Saving a listing refuses pending, rejected or foreign uploads (`checkUploadedPhotos`, in the server-only `lib/host/photo-status.ts`; `uploaded-photos.ts` keeps the helpers the browser uses).
- Hosts can't book their own or unlisted listings.

## Listing views (api mode)

- `/rooms/[id]` renders `ListingViewBeacon` (one `fetch` POST with `keepalive` per page view, a ref guarding strict mode's double effect) unless the viewer is the host.
- It posts to `app/api/listings/[id]/views` (204 no-op in mock mode, `LISTING_ID_PATTERN` check, then `relayToApi` with `session: false`).
- Counts come from `getRepositories().listingViews.weekly(id)` (null in mock mode or on failure, logged), and `lib/insights/views.ts` holds the copy (`guestViewsText` on the room page, `hostViewsText` on `/host/listings`).

## Chat (api mode only)

`chatEnabled()` in `lib/chat/config.ts`, mockable in page tests. The browser talks to the chat service directly.
- `lib/chat/connection.ts` (`connectChat`) wraps `@microsoft/signalr`: WebSockets + `skipNegotiation`, `withAutomaticReconnect`, a fresh token from `GET /api/chat/token` on each connect, hub errors reduced to the server's own words, one handler per hub event registered before `start()`, `onStatusChange` reporting `connected` / `reconnecting` / `disconnected`.
- `InboxList` and `ConversationThread` use it through `useChatConnection` (which adds `connecting`; the composer is enabled only when `connected`). Each message carries an `sr-only` sender, and only the other person's new messages reach the `role="status"` region.
- Components are tested with `fakeConnection()` from `lib/chat/test-connection.ts`.
- `GET /api/chat/token` relays the session to `POST /api/auth/chat-token` and adds `hubUrl` (`CHAT_HUB_URL`, the gateway).
- `POST /api/chat/conversations` looks the listing up, refuses your own, and vouches for its host to the chat service with `CHAT_SERVICE_KEY` (`hostIsDemo` = a seed listing); host listings without a profile name their host "Your host".
- **Message host** sits under the HostCard on `/rooms/[id]` (a login link when signed out).

## Smart chat box

On when `assistantEnabled()` in `lib/assistant/config.ts`: api mode with `ASSISTANT_HTTP`.
- **Mounting:** `AssistantSlot` in the root layout renders `AssistantChatBox`: the **Ask** button and the panel, with Escape closing it and focus returning to the button. Being in the layout, the conversation survives page navigation.
- **Asking:** on `/rooms/[id]` each question carries that `listingId`. The history (minus failed answers) is cut to 10 messages of up to 1000 characters, and an answer goes back with a `Places shown: Title (id), …` line for its cards, so a follow-up ("is the first one free?") can look them up.
- **Rendering:** plain text only (the model's bold marks and heading hashes are stripped). Each turn has an `sr-only` speaker, and the finished answer is announced once in a `role="status"` region.
- **Transport:** `lib/assistant/client.ts` (`askAssistant`) reads the NDJSON stream line by line (lines can be split across chunks, and unknown events are skipped). `POST /api/assistant` relays to the service with `relayToApi(…, { session: false, timeoutMs: 180000 })` (404 in mock mode, 503 without `ASSISTANT_HTTP`).
- **Catalog routes:** the public `GET /api/listings/[id]` and `GET /api/listings/[id]/quote?checkIn&checkOut&guests` are the assistant's tools' data. The quote applies the booking rules: `bookingRequestSchema`, `bookingRefusal` (unlisted, guest cap: the one copy, shared with `POST /api/bookings` and `/book/[listingId]`), half-open overlap with `bookings.availability`, `calculatePriceBreakdown`; it names the listing's `title`.

## Announcements

On when `broadcastsEnabled()` in `lib/notifications/config.ts`: api mode with `NOTIFICATIONS_HTTP`.
- **Stream:** `NotificationsProvider` (root layout, `enabled` from the server) opens one `EventSource` on `GET /api/notifications/stream` (`BROADCAST_STREAM`) while its tab is on screen (a browser allows a site 6 connections over HTTP/1.1, all tabs together; on coming back, what the tab missed pops up) and keeps the last 20 (deduplicated by id). `recent` events (sent before the page opened) only fill the list; `broadcast` events (news) also pop up.
- **The route** relays the notification service's `/events` (forwarding `Last-Event-ID`, `cache-control: no-cache, no-transform` so nothing buffers it, closed with the browser's request). It answers 204 when off (EventSource stops for good) and `retry: 15000` with no events when the service is unreachable.
- **Bell:** `NotificationBell` (in `TopNav`, at every width; nothing outside the provider) shows the unread count (ids above the `notifications:last-read` id in localStorage; `9+` on the badge, the full count in its name), swings on news (`bell-ring`), and opens a panel (a disclosure: `useLightDismiss`, shared with `AccountMenu`) listing them with `timeAgo`. Opening or closing the panel reads everything; the ones that were unread keep a "New" dot while it's open.
- **Toast:** `BroadcastToast` (rendered by the provider) is a white card under the nav. Its Rausch timer bar runs 8 s in CSS (`toast-timer`, paused on hover and focus) and its `animationend` dismisses it, as do its button and Escape. While the panel is open the card stays hidden, but its always-present `<output>` still reads the news once.

## Core types

All shared domain types live in `lib/types.ts`: `Listing`, `Host`, `Review`, `City`, `CATEGORIES`, `Category`, `User`, `Wishlist`, `Booking`.

## Pages

All are rendered per request: the root layout awaits `connection()`, because the server's settings don't exist at build time.

- `/`: homepage: `TopNav` + `StickyHomeSearch` + `HomeListings` + `CityLinkGrid` + `Footer`
- `/s/[location]`: search results (list, filters, map)
- `/rooms/[id]`: listing detail. A server component: fetches listing/host/reviews from repositories, then full-width bands: the map, things to know, up to four experiences and four other stays in the same city (hidden when there are none)
- `/experiences`, `/experiences/[id]`, `/services`, `/services/[id]`: the experience and service catalogs
- `/design-system`: component gallery (development reference)
- `/wishlists`, `/wishlists/[id]`, `/trips`, `/trips/[id]`, `/book/[listingId]`, `/inbox`, `/inbox/[id]`: gated server pages (`requireSession` redirects to `/login?next=…`); the inbox pages show `ChatOffNotice` in mock mode
- `/host`: "Become a host" landing (public); `/host/listings`, `/host/listings/new`, `/host/listings/[id]/edit`, `/host/reservations`: the gated host dashboard
- `/login`, `/register`: the form, then "or" and the provider buttons; `/login/sso`: work email for enterprise SSO; `/account/security`: gated "Login & security" (email, password, connected accounts); `/auth/mock-provider`: mock mode's demo identity provider

## Testing

- Import `render`, `screen`, `userEvent` from `@/lib/test-utils` (not directly from RTL).
- Tests assert class names to verify token usage (e.g., `expect(el.className).toContain("bg-rausch")`).
- jsdom has no `AnimationEvent`, so React DOM would listen for `webkitAnimationEnd`: `lib/test-animation-event.ts`, imported in `vitest.setup.ts` before React DOM loads, adds one, so `fireEvent.animationEnd` reaches `onAnimationEnd`.
- E2E tests live in `e2e/`; `playwright.config.ts` auto-starts the dev server. The suite assumes mock mode (`logIn` uses mock accounts), so run it with the Aspire stack stopped: Aspire's proxy keeps port 3000 even when the `frontend` resource is stopped, and against api mode the live announcements stream also keeps every page from reaching `networkidle`.
- Playwright runs a `desktop` (1280×800) and a `mobile` (Pixel 7) project; `e2e/a11y.spec.ts` is an axe gate (WCAG 2.1 AA, serious and critical fail); shared e2e helpers live in `e2e/helpers.ts`.
- TDD workflow: write failing test → minimal implementation → passing test → commit.

## Conventions

- **Responsive:** mobile-only UI is a separate component shown with `md:hidden`, never a viewport check in render.
- Kept by the Sonar scan:
  - Components take their props as `Readonly<...>`.
  - An in-memory implementation of a Promise-returning interface (the mock repositories, the mock auth gateway) isn't `async` without an `await`: it returns `Promise.resolve(...)`.
  - Modal dialogs are a native `<dialog>` opened with `showModal()` on mount (focus trap, Esc, `::backdrop`), restoring focus to the opener on unmount; a backdrop click closes the filter panel and the mobile nav. The assistant panel is a non-modal `<dialog open>`, so the page stays usable beside it.
  - Live regions are `<output>` (role `status`); errors keep `role="alert"`.
- maplibre-gl 6 can't find its worker inside a bundled chunk: `components/features/search-results/listing-map.tsx` calls `setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString())`, so Next emits the worker as an asset (`RoomMapCanvas` imports that module, so it gets the worker too).
