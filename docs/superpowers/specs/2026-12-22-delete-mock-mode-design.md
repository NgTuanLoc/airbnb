# Delete the mock data mode; e2e against Aspire

Architecture review of 2026-12-22, items #6 and #5 (phase 4). The previous phase: `2026-12-22-backend-owns-host-data-design.md`.

## Why

The frontend ran on two data sources. Mock mode repeated the API's rules in TypeScript (pricing, availability, refusals, search filters, sign-in), and `seed:export`/`seed:check` kept two copies of the catalog identical. Since phase 3 the API owns all the data, so mock mode only costs. The e2e suite tested mock mode only, and CI ran none of it.

## Approaches

- **Delete mock mode; unit tests keep in-memory fakes (chosen).** Production has one path, and the unit tests keep their speed and their data.
- Keep mock mode for demos without Docker: keeps the duplication the review is about.
- Unit tests against a real API: slow, and the backend's integration tests already cover the API.

## Production frontend

- `apiBaseUrl()` (`lib/api-base-url.ts`: `API_HTTP`, or it throws) replaces `dataSource()`. `DATA_SOURCE` and the AppHost's `Frontend:DataSource` go.
- `getRepositories()` and `getAuthGateway()` are the HTTP ones. Gone: `lib/data`, `lib/repositories/mock`, `combined.ts`, `hostProfiles`, `lib/search/match-listing.ts`, the mock auth gateway and its demo identity provider (`/auth/mock-provider`, `MockProviderForm`), `ChatOffNotice`, the `uploadsEnabled` switch.
- What was api-only is always on: chat, photo uploads, listing views. The assistant and the announcements keep their own settings (`ASSISTANT_HTTP`, `NOTIFICATIONS_HTTP`).
- **Prices come from the API's quote.** The reservation card asks `GET /api/listings/{id}/quote` (Next's relay) once dates are picked, and `/book` asks `bookings.quote()`. `calculatePriceBreakdown` and its fees go. `POST /api/bookings` passes the request on, and the API checks and prices it.
- The search bar's suggestions are the API's cities, passed down from the homepage, which loads them already.
- The host form's photo gallery is a fixed list of the twelve Unsplash photos it showed (they were computed from the seed).

## Unit tests

- `lib/test/fakes/` (the old in-memory repositories and auth gateway) over `lib/test/fixtures/` (the old `lib/data`), installed for every test file by `vi.mock` in `vitest.setup.ts`. Tests of the real modules unmock them. ESLint keeps production code from importing `lib/test/`.
- The fixtures are test data now and may drift from the backend's seed JSON, which is the only production data and is edited by hand (`seed:export`, `seed:check` and `scripts/` go).

## e2e

- Runs against the Aspire stack: `npm run e2e` with `aspire run` up (`E2E_BASE_URL`, default `http://localhost:3000`; Playwright starts no server).
- Repeatable against one database: each test signs up its own accounts, books only listings it created as a fresh host, and unlists them when it's done.
- The announcements stream is answered 204 (the app's "off" answer), so pages reach `networkidle` again.
- Dropped: the demo provider's Google, GitHub and SSO round trips. The AppHost smoke test signs in through Keycloak; the SSO form's unknown-domain message stays.
- CI: the AppHost smoke test runs the suite against the stack it started (`E2E_BASE_URL` = the frontend's endpoint), and the `apphost` job installs Chromium.

## Rulings

- e2e leaves its accounts, unlisted listings and bookings in the stack's database, like the smoke test, which shares the `aspire run` containers.
