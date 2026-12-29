# Admin console

The operator's view of the running site: what's happening (the audit trail as a live feed and a chart), income, rooms, bookings and accounts, read-only. Independent of the site: its own backend and SPA, which read the API and the audit service and never write. Spec: `docs/superpowers/specs/2026-12-27-admin-console-design.md`, and for its look `docs/superpowers/specs/2026-12-28-admin-console-look-design.md`; diagram: `docs/architecture/admin.html`.

## Layout

- `src/Airbnb.Admin`: ASP.NET Core (.NET 11), port 5301 (launch profile `http`). Its own solution (`Airbnb.Admin.slnx`), also in the root `Airbnb.slnx`; shares only `backend/src/Airbnb.ServiceDefaults`.
  - `Session.cs`: `POST/GET/DELETE /api/session`. One password (`Admin:Password`, the AppHost's `admin-password` parameter), compared in fixed time, 10 tries a minute per address; an HttpOnly cookie, 8 hours from the last request. Everything else needs it.
  - `Forwarding.cs`: `GET /api/admin/{**path}` to the API's `/api/admin/...` with `X-Admin-Key` = `Admin:ApiKey`; `GET /api/audit/entries[/daily]` to the audit service with `X-Service-Key` = `Admin:AuditKey`. GETs only; dot segments refused; an upstream that refuses the key or doesn't answer is a 502, so the SPA never reads an upstream's 401 as being signed out.
  - `ServiceHealth.cs`: `GET /api/services`: each name in `Admin:Services` checked at `http://{name}/health` (service discovery, 2 s each).
- `web`: the SPA. React 19, Vite 8 (port 3001; `/api` proxied to the backend), TypeScript, Tailwind 4, TanStack Router (code-based, `src/router.tsx`) and Query, zod, lucide. No prettier config: format only the files you change (`npx prettier --print-width 120 --write <files>`).
  - The look is the "Lamplit" design: its colours, type and radii in `src/index.css` (`@theme`). Dark by default, light when picked in the round menu (`components/ThemeToggle.tsx`, kept in localStorage as `admin-theme`, applied by `index.html` before the first paint): each colour is a `light-dark()` pair, the night scene's are the same in both. axe checks every page in both themes (`e2e/a11y.spec.ts`). Charts are drawn by hand (`components/ColumnChart.tsx`), as is the Overview's night skyline (`components/Skyline.tsx`, also behind sign-in). Filters are pills that are links (`lib/pill.ts`), so the URL keeps them.
- `tests/Airbnb.Admin.Tests`: the backend's tests (session, forwarding, health, the contract).

## Contracts

`web/src/api/{api,audit,console}.openapi.json` are the three documents the SPA reads: the API's `admin` document (`/api/admin/listings|bookings|stays|income|accounts`, `backend/CLAUDE.md`), the audit service's and the console's own. Each backend's contract test rewrites its copy and fails when it changed. Commit it with the zod schemas `npm run api:generate` makes from them (`src/api/generated`, checked by CI).

## Commands (from `web/`)

| Command | What |
|---|---|
| `npm run dev` | the SPA alone (needs the backend: `aspire run` starts both, the console at http://localhost:3001) |
| `npm test` / `npm run lint` / `npm run typecheck` / `npm run build` | Vitest (jsdom), oxlint, tsc |
| `npm run e2e` | Playwright with axe on desktop and Pixel 7: starts a fake API and audit service (`e2e/fake-upstream.mjs`, port 5399), the backend and Vite on 3101. Ports 3101, 5301 and 5399 must be free, and no other Vite for this app may run. |
| `dotnet test --project ../tests/Airbnb.Admin.Tests` | the backend's tests |

Under `aspire run` the sign-in password is the `admin-password` parameter: generated once and kept in the AppHost's user secrets (`Parameters:admin-password`), shown on the dashboard's parameter. The console runs under `aspire run` only, not in the local cluster.
