# Airbnb Clone

Monorepo: a Next.js frontend, an ASP.NET Core modular monolith, and four microservices, all run together by one Aspire AppHost. Architecture diagrams of every feature: open [`docs/architecture/overview.html`](docs/architecture/overview.html) in a browser.

| Folder | What | Stack |
|---|---|---|
| `frontend/` | Web app | Next.js 16, React 19, TypeScript, Tailwind v4 |
| `backend/` | API, the photo-processor function, and the Aspire AppHost that runs everything | ASP.NET Core (.NET 11) modular monolith, Aspire 17, PostgreSQL, Redis, Kafka, Azure Functions |
| `services/notifications/` | Booking emails, review reminders, site announcements | .NET 11, Airbnb.Messaging (RabbitMQ client), PostgreSQL, MailKit, Server-Sent Events |
| `services/payments/` | Card payments, and the fake payment provider they go through | .NET 11, Airbnb.Messaging (RabbitMQ client), PostgreSQL, signed webhooks |
| `services/chat/` | Guest–host messages | .NET 11, SignalR, MongoDB, Redis, YARP |
| `services/assistant/` | The smart chat box | .NET 11, Microsoft.Extensions.AI, Ollama |
| `admin/` | The operator console: activity, income, rooms, bookings, accounts, service health (read-only) | .NET 11, React 19, Vite, TanStack Router and Query, Tailwind v4, Recharts |
| `docs/` | Specs, plans and the architecture diagrams (`docs/architecture/`) | Markdown, HTML |
| `ci/` | Local CI: what GitHub Actions runs, also as a pre-push hook | sh |
| `tools/sonar/` | Local SonarQube scan | PowerShell, Docker |
| `notebooks/` | A SQL notebook against the backend's database | SQL |
| `.devcontainer/` | Linux dev container (Macs older than macOS 15, Codespaces) | Docker |

Every .NET project takes its SDK, build settings and package versions from the repo root (`global.json`, `Directory.Build.props`, `Directory.Packages.props`), and `Airbnb.slnx` holds them all.

## Prerequisites

- Node.js 24
- .NET 11 SDK (pinned by `global.json`)
- Docker Desktop (Aspire containers and the integration tests)
- Aspire CLI, on the AppHost's Aspire version: `dotnet tool install -g aspire.cli --version 17.0.2`
- Azure Functions Core Tools v4 (Aspire runs the photo-processor function with `func`): `npm i -g azure-functions-core-tools@4`
- ReportGenerator (optional, for backend coverage summaries): `dotnet tool install -g dotnet-reportgenerator-globaltool`

## Frontend

```bash
cd frontend
npm ci
npm test           # Vitest
npm run e2e        # Playwright, against the running stack
```

The frontend reads everything from the backend, so it runs under Aspire: `aspire run` (below) starts it on http://localhost:3000 with the API's address (`API_HTTP`) and the services'. `npm run dev` on its own works only with those set.

`npm run e2e` drives http://localhost:3000 (`E2E_BASE_URL` points it elsewhere), so start `aspire run` first. It signs up its own people and lists its own places, which stay in the stack's database (unlisted). The AppHost smoke test runs it too, against the stack it starts.

## Backend

Run from PowerShell; Docker must be running. On a Mac older than macOS 15 (Aspire's orchestrator needs 15+), or in GitHub Codespaces, open the repo in the dev container (VS Code: **Dev Containers: Reopen in Container**) and run the same commands in its terminal.

```powershell
cd backend
aspire run    # dashboard + postgres, redis, messaging (LavinMQ), kafka, mailpit, mongo, ollama, migrations, api, notifications, payments, payment-provider, chat (×2), gateway, assistant, frontend (http://localhost:3000, on the API), admin + admin-web (the console, http://localhost:3001)
dotnet test --solution ../Airbnb.slnx   # every .NET test project, backend and services: unit, architecture, integration, AppHost smoke (Docker; the smoke test needs port 3000 free and runs the browser suite, so `npx playwright install chromium` in frontend/ once)
```

### Running it

- The dashboard URL is printed on start. The API answers at http://localhost:5283 (`/health`, and `/scalar` for the API reference in Development).
- Without the Aspire CLI: `dotnet run --project src/Airbnb.AppHost`.
- In VS Code, start it from a regular terminal (or F5): a plain `aspire run` in the Aspire extension's own terminal fails with "Aspire debug session is not initialized".
- In the local dev container the dashboard and Keycloak are served with the container's own development certificate, which your browser doesn't trust: continue past the warning.
- The browsing tools (`pgweb`, `kafka-ui`, `mongo-mongoexpress`, `ollama-openwebui`) and the extras (`keycloak` for the Acme SSO, `umami`, `dab`) wait for **Start** in the dashboard (or `aspire resource <name> start`), so a run starts only what the app needs.
- Containers are persistent between runs. `aspire stop --force` removes them; the Postgres data volume survives until `docker volume rm`.
- Debugging a request: every response names its trace, in the `X-Trace-Id` header (the frontend's `/api/*` routes and every .NET service) and as `traceId` in the JSON envelope. Paste it into the dashboard's **Traces** search, or open `/traces/detail/<traceId>` on the dashboard. The frontend passes its trace on to the API (`traceparent`), so one id shows everything a browser request caused: the API's endpoints, database queries, cache and the services it called.

### The API

- Read API (all under `/api`, try them in `/scalar`): `GET /listings`, `/listings/{id}`, `/cities`, `/experiences`, `/experiences/{id}`, `/services`, `/services/{id}`, `/hosts/{id}`, `/reviews?subjectId=…`. Each module seeds its tables from its `Data/Seed/*.json` (60 homes in 12 cities, 30 experiences, 24 services and their reviews); an older database gets them on the next start.
- Write API: `POST /api/reviews` with `{ subjectType: "stay" | "experience", subjectId, authorName, rating (1–5), body }` → 201 with the review. The listing's or experience's rating and review count update a moment later, via the message broker (LavinMQ by default); the trace shows up in the dashboard. Try it in `/scalar`.
- Message broker: the review and booking events (our own small bus, `backend/src/Airbnb.Messaging`) go through the `messaging` resource, LavinMQ by default (its management UI is on http://localhost:15672, guest/guest). Both brokers speak AMQP 0-9-1, so switching changes nothing in the API: set `Messaging:Broker` to `RabbitMQ` in `src/Airbnb.AppHost/appsettings.json` to use RabbitMQ again. Integration tests follow the `MESSAGING_BROKER` environment variable the same way (LavinMQ unless it is `RabbitMQ`).

### The services

- Notification service (`services/notifications`): guests get an email when a booking is confirmed or cancelled, and a review reminder the morning after check-out. The monolith only publishes `booking-confirmed` / `booking-cancelled` events to the `booking-events` exchange on `messaging`; the service consumes them on its own queue, keeps its own `notifications` database and sends through `mailpit` (open its web UI from the dashboard to read every email). Run **Send due reminders now** on the `notifications` resource to get the review reminders without waiting for check-out. Run **Broadcast a message** on it (or `aspire resource notifications broadcast --message "…"`) to show an announcement on every page open on the site right away: the service streams it as Server-Sent Events, which the frontend relays. It pops up under the nav, and the bell beside the account menu keeps the last 20 with an unread count, so visitors who arrive later find it there too. Its tests run from `services/notifications` with `dotnet test`.
- Payment service (`services/payments`): "Confirm and pay" takes a card. The monolith saves the booking as pending (holding its nights), then calls the service over HTTP (`X-Service-Key` = the `payments-service-key` parameter; 4 s per attempt, 3 attempts, the booking id as the idempotency key): success confirms it, a decline frees the nights (402), and a charge still processing (or no answer) leaves it pending (202, "Payment processing"). Cancelling a confirmed booking refunds it (the service hears `booking-cancelled` on its own queue). Its tests run from `services/payments` with `dotnet test`.
- Payment provider and webhooks (`payment-provider`, beside the payment service in `services/payments`): a fake Stripe that the payment service charges through. It answers at once and reports every change of a charge by webhook: a POST to the payment service's `/webhooks/provider`, signed with the `payment-webhook-secret` parameter (Stripe's `t=…,v1=…` scheme), retried until it gets a 2xx. The payment service checks the signature over the raw body, refuses old timestamps, records each event id once (a repeat changes nothing) and announces the outcome on the `payment-events` exchange, from which the API confirms or declines the booking. The trip page refreshes itself while it says "Payment processing", so the slow test card's booking turns Confirmed about 10 s later without a reload. A lost webhook is recovered by the API's reconciler (every 2 minutes): reading a processing payment asks the provider. On the `payment-provider` resource, **Resend the latest webhook** sends a duplicate (the payment service ignores it) and **Dispute a payment** plays the guest's bank (the payment turns `disputed`). To watch the retries, stop `payments` in the dashboard during a slow charge and start it again: the delivery lands once it's back. No real money: test cards `4242 4242 4242 4242` (succeeds), `4000 0000 0000 0002` (declined), `4000 0000 0000 9995` (insufficient funds), `4000 0000 0000 0119` (the provider errors twice, the payment service retries and it succeeds), `4000 0000 0000 0077` (the provider takes 10 s, so the booking goes pending until its webhook); any future expiry, any CVC. Only brand and last 4 digits are stored.
- Chat service (`services/chat`): **Message host** on a listing page opens a conversation, and replies arrive live in **Messages** (`/inbox`, also in the account menu). It's the one service the browser talks to directly. The frontend fetches a 10-minute token the API signs (`chat-token-key`) and the hub's address. It then opens a WebSocket through the `gateway` resource (YARP, route `/chat/*`) to one of two `chat` instances, which reach each other's connections through Redis. Conversations and messages live in MongoDB; open Mongo Express from the dashboard to browse them. Seed listings have demo hosts with no accounts, so the first message in such a conversation gets an automatic reply about 1.5 s later. To chat for real, sign in as one user, create a listing, and message it from a second browser signed in as another. Its tests run from `services/chat` with `dotnet test`.
- Smart chat box (`services/assistant`): the **Ask** button on every page opens an assistant. Guests ask it to find a place ("a cabin for 4 in Aspen under $200"), about the place they're looking at ("is it free May 3 to 6, and what would it cost?"), or how the site works ("how do I cancel?"). Answers stream in as they're written, with links to the places a search found.
  - It runs a local model on Ollama through Aspire's Ollama integration: no API keys, and nothing leaves your machine.
  - The first `aspire run` downloads the model (`qwen2.5:3b`, about 2 GB) into the `ollama` volume, so the assistant starts once that's done. Watch the `assistant-model` resource in the dashboard.
  - Set `Assistant:Model` in `src/Airbnb.AppHost/appsettings.json` to use another Ollama model that can call tools (for example `llama3.1:8b`). Set `Assistant:Gpu` to `true` to use an NVIDIA GPU; it fails to start without one. On the cluster, set `Assistant:TrustedProxyNetworks` to your pod CIDR (comma-separated CIDRs) so each guest gets their own assistant rate limit; without it, only loopback is trusted and all guests share one.
  - Answers come only from the real listings, their calendars and prices, and a short guide to the site. It can't book, cancel or see anyone's trips. On CPU an answer takes from a few seconds to about a minute.
  - To chat with the model directly, start the `ollama-openwebui` resource (Open WebUI) from the dashboard.
  - Its tests (a scripted model, no Ollama) run from `services/assistant` with `dotnet test`.

### More features

- Photo uploads: `storage` is Azure Blob Storage, run as the Azurite emulator with a persistent volume. The API stores each uploaded original there, and the `photo-processor` Azure Function (`src/Airbnb.Functions`, blob-triggered) checks it's a real image, turns it upright, drops its metadata (GPS included) and saves it as WebP, at most 2560 px. The API serves only that processed copy, at `GET /api/photos/{id}/image`.
- Listing views (Kafka): every listing page records a view, which the API publishes to the `listing-views` topic on `kafka`. The Insights module counts the views per listing per day: guests see "N views in the past week" and hosts see their last 7 days on `/host/listings`. Start `kafka-ui` from the dashboard to browse the topic and the `insights-listing-views` consumer group. The topic keeps every view forever, so **Rebuild view stats** (a command on the `api` resource, or `aspire resource api "api-http-http-post-/api/insights/rebuild"`) wipes the counts and recounts them from the log. A k6 run records about a thousand views.
- Load tests (k6, `backend/perf/k6`): the `k6` resource runs the load test when you press Start on it in the dashboard (or `aspire resource k6 start`), and the resources nested under it run the others the same way (`aspire resource k6-smoke start`):
  - `k6-smoke`: one visitor through every journey, three times. Run it first: any failed request fails it.
  - `k6`: a minute at normal load. 20 guests browse homes (a filtered search, a listing with its host, reviews, availability, a quote, and a view through Kafka), 5 browse experiences and services, and 10 members read their account and trips and save homes to a wishlist. Every endpoint's p95 must stay under 500 ms.
  - `k6-stress`: 25, 50, 100, then 200 visitors, a minute each, with a row per step to show where it degrades.
  - `k6-spike`: 190 visitors join 10 for 30 seconds. Before and after the spike (the recovery) must hold 500 ms.
  - `k6-soak`: 20 visitors for 30 minutes, in ten 3-minute parts, to catch a p95 that creeps up.
  - `k6-breakpoint`: visits arrive faster and faster, from 10 to 300 a second over 10 minutes, until over 5% fail or the p95 passes 2 s. It stops there and reports the rate it reached.
  - `k6-bookings`: the write path for a minute. Bookings with every test card (approved, declined, short of funds, retried, processing), each read back and cancelled, while racers send ten identical requests at once and check that only one books. Stays are 10 to 20 years ahead, so they never take real dates, but they do send emails and audit entries.
  - `k6-chat`: 20 people message each other in pairs on the chat hub for 90 seconds, through the gateway and both chat instances, timing connections, sends and deliveries.
  - The k6 users (`k6@perf.test`, `k6-booker@perf.test` and `k6-chat-1@perf.test` to `k6-chat-20@perf.test`) are registered on the first run, with the generated `k6-user-password` parameter.
  - While a test runs, its **Live dashboard** link shows k6's charts. When it ends, its **Last report** link (or **Last run's report** on `k6-report`) opens the report: every endpoint's request count, failure rate and avg/median/p90/p95/p99/max, sortable and filterable, with a row's latency spread on click, plus the scenarios, the parts of the run, the test's own measures, the checks, the connection phases and a link to its charts over time (files in `backend/perf/k6/reports/`, gitignored, replaced by each run). The log has the same table, and the resource ends as failed when a threshold is crossed.
  - Under `aspire run` the API's per-IP rate limits are raised to 1,000,000 a minute, so the limiter doesn't throttle k6.

## Local Kubernetes

The same AppHost deploys the whole app to Docker Desktop's Kubernetes cluster as a Helm chart, instead of a cloud provider.

1. Turn on Kubernetes in Docker Desktop (Settings → Kubernetes), and install Helm 4.2 or later (`winget install Helm.Helm`).
2. Stop `aspire run` if it's running: both use ports 3000, 5000, 8025 and 8080.
3. From PowerShell: `pwsh backend/deploy-local.ps1`.

The script refuses to run unless kubectl's context is `docker-desktop`, since `aspire deploy` installs into whatever the current context is. It starts a local image registry (the `airbnb-registry` container on port 5001), then runs `aspire deploy`, which builds every image, pushes them there and installs the chart into the `airbnb` namespace. The first deploy takes a few minutes; later ones reuse the build cache and upgrade the release in place. Then open:

| What | URL |
|---|---|
| The app | http://localhost:3000 |
| Aspire dashboard (traces, logs, metrics) | http://localhost:18888 |
| Mailpit (the emails) | http://localhost:8025 |
| Keycloak (Acme SSO: `alex@acme.test` / `acme-demo`) | http://kubernetes.docker.internal:8080 |

- Data lives in persistent volumes, so it survives pod restarts and redeploys. Generated secrets (database passwords, service keys) are kept in `~/.aspire/deployments`, outside the repo.
- Under the hood: `kubectl get pods -n airbnb`; the generated chart is in `backend/src/Airbnb.AppHost/aspire-output` (gitignored). Services may restart a few times on the first start while their databases come up.
- The model download (about 2 GB) runs as the `ollama-pull-…` Job, so the smart chat box answers once it completes.
- k6 runs only under `aspire run`.
- Remove everything, data included: `kubectl delete namespace airbnb`.

## Sign in with Google, GitHub or SSO

- **Under Aspire**: start the `keycloak` resource in the dashboard, then "Continue with SSO" with `alex@acme.test` (or `sam@acme.test`), password `acme-demo`, signs in through the bundled Keycloak "Acme Corp" realm. Keycloak's admin console is the `keycloak` resource in the dashboard (user `admin`, password in the `keycloak-password` parameter).
- **Real Google and GitHub**: register an OAuth client, then put its credentials in the AppHost's user secrets. The buttons appear on the next `aspire run`.

| Provider | Register at | Callback URL |
|---|---|---|
| Google | Google Cloud console → APIs & Services → Credentials → OAuth client ID (Web application) | `http://localhost:3000/api/auth/callback/google` |
| GitHub | GitHub → Settings → Developer settings → OAuth Apps | `http://localhost:3000/api/auth/callback/github` |

```powershell
cd backend
dotnet user-secrets set "Identity:Google:ClientId" "<client id>" --project src/Airbnb.AppHost
dotnet user-secrets set "Identity:Google:ClientSecret" "<client secret>" --project src/Airbnb.AppHost
dotnet user-secrets set "Identity:GitHub:ClientId" "<client id>" --project src/Airbnb.AppHost
dotnet user-secrets set "Identity:GitHub:ClientSecret" "<client secret>" --project src/Airbnb.AppHost
```

- Signing in with a provider whose email already belongs to a password account is refused, so nobody inherits an account by registering its email first. Log in with the password, then connect the provider under **Login & security** in the account menu.
- To add a company's SSO, give the API an `Identity:External:Sso:<id>` connection (name, email domains, OIDC authority, client id and secret), and register `<frontend>/api/auth/callback/sso-<id>` as the redirect URI with their identity provider.

## Code quality (SonarQube)

`pwsh tools/sonar/scan.ps1` scans the backend, the services and the frontend with a local SonarQube (Docker), prints the quality gate and the open issues, and writes them to `tools/sonar/.local/`. It runs the tests first, for coverage (`-SkipTests` reuses the last run's). See [tools/sonar/README.md](tools/sonar/README.md).

## Working with Claude Code

`CLAUDE.md` at the root covers the whole repo; `frontend/`, `backend/` and each service under `services/` have their own, which Claude Code loads when it works there.
