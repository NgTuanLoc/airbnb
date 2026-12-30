# Backend

ASP.NET Core (.NET 11) modular monolith orchestrated by Aspire 17. Commands run from `backend/`: Aspire's from PowerShell, with Docker running. The SDK, the build settings and every package version come from the repo root (root CLAUDE.md, "Shared .NET settings"). Design: `docs/superpowers/specs/2026-09-26-backend-modular-monolith-design.md`.

## Layout

- `src/Airbnb.AppHost`: Aspire; runs the backend, the services in `services/` and the frontend
- `src/Airbnb.Api`: the host
- `src/Airbnb.ServiceDefaults`: shared with every service
- `src/Airbnb.SharedKernel`, `src/Airbnb.MigrationService`
- `src/Airbnb.Functions`: the photo-processor Azure Function
- `src/Modules/<Name>`: Stays, Experiences, Services, Hosts, Reviews, Identity, Bookings, Media, Insights, Wishlists; most with a Contracts project (`src/Modules/<Name>/Airbnb.Modules.<Name>.Contracts`: plain interfaces and records other modules may reference)
- `tests/Airbnb.UnitTests`, `tests/Airbnb.ArchitectureTests`, `tests/Airbnb.Api.Tests` (integration), `tests/Airbnb.AppHost.Tests` (Aspire smoke test)
- `perf/k6/`: the k6 tests (load, smoke, stress, spike, soak, breakpoint, bookings, chat)
- `deploy-local.ps1`: the local Kubernetes deploy

## Commands

```bash
aspire run                              # whole stack + dashboard
pwsh deploy-local.ps1                   # the same stack on Docker Desktop's Kubernetes (app on localhost:3000)
dotnet test --solution ../Airbnb.slnx   # all test projects, backend and services (Microsoft Testing Platform)
dotnet test --project tests/Airbnb.UnitTests --filter-class "Airbnb.UnitTests.Api.EnvelopeProblemDetailsWriterTests"
dotnet test --solution ../Airbnb.slnx --coverage --coverage-output-format cobertura   # coverage files under TestResults/
reportgenerator -reports:"TestResults/*.cobertura.xml" -targetdir:TestResults/report -reporttypes:TextSummary "-classfilters:-*.Generated*;-System.Runtime.CompilerServices*"   # summary without source-generated code
```

## HTTP conventions

- **Envelope:** every `/api` response body and every framework-generated error body is the frontend envelope `{ success, data?, error?, meta?, code?, traceId? }` (`Airbnb.SharedKernel.ApiResponse`).
  - `code` is a machine-readable failure reason, set only where a client must tell failures apart, e.g. the external sign-in endpoints.
  - `traceId` is the trace of the request writing it, read from `Activity.Current` as it's serialized, so a cached envelope names its own request.
  - `/health`, `/alive`, `/openapi/v1.json` and `/scalar` keep their standard formats.
  - Framework errors are reshaped by `Airbnb.Api/Errors/EnvelopeProblemDetailsWriter`; 5xx messages never carry details.
  - Integration tests pin error bodies with `Envelope.Error(response, message)`.
- **Contract:** the OpenAPI document is the frontend's contract: `ApiContractTests` compares it with `frontend/lib/api-client/openapi.json`, rewrites that file and fails when they differ. Commit it, with the zod schemas `npm run api:generate` (in `frontend/`) makes from it. So the document says what goes over the wire: JSON numbers are strict (the web default also reads them from strings, which the document would then allow), and a `WhenWritingNull` property isn't required (a schema transformer in `Program.cs`). Every slice's body is a nested `Command`, so its schema takes the slice's name (`SubmitReviewCommand`); `ApiContractTests` checks a few.
- **Unexpected errors:** `UseDefaultExceptionHandler` (ServiceDefaults; the API and every service call it) logs them and answers with a problem response: its `traceId`, no details even in Development, and a malformed request keeps its 400. The API's writer, registered before `AddServiceDefaults`, turns that into the envelope.
- **Log levels:** ServiceDefaults keeps `Microsoft.AspNetCore`, EF Core's SQL and `HttpClient` at Warning (the traces show them); a `Logging:LogLevel` setting for the same category overrides it. Tests read logs with `LogCapture`.
- **Trace ids:** every response of every .NET service carries `X-Trace-Id` (ServiceDefaults' `TraceIdStartupFilter`, first in the pipeline, so rate-limit and error responses have it too; ASP.NET Core continues a caller's `traceparent`).
- **Validation:** request records are `public` but nested inside `internal` slice classes, and each module calls `services.AddValidation()` in its own `AddXModule`: the .NET validation generator ignores `internal` types and only registers types for `AddValidation()` calls in the same assembly.
- **Proxies and rate limits:** `UseForwardedHeaders` trusts loopback proxies only (the Next server in Aspire); the rate limiter partitions by the forwarded browser IP. Behind another proxy, configure `KnownProxies`/`KnownNetworks`.

## Modules

- A module lives at `src/Modules/<Name>/Airbnb.Modules.<Name>/`:
  - `<Name>Module.cs`: the only public type (`Add<Name>Module`, `Add<Name>ModuleDatabase`, `Map<Name>Endpoints`).
  - `Features/<Slice>/`: one `internal static partial class <Slice>` split into `<Slice>.Request.cs` (the `Query`/`Command` records), `<Slice>.Response.cs` (slice-only DTOs), `<Slice>.Handler.cs`, `<Slice>.Endpoint.cs` (`Map`). A slice whose logic is a short lambda has only the Endpoint file.
  - `Domain/` (entities, shared DTOs and rules), `Integration/` (implementations of the module's Contracts interfaces), infrastructure folders (`Payments/`, `Projection/`, `Sessions/`, `External/`).
  - `Data/<Name>DbContext.cs` registered through `SharedKernel.Persistence.ModuleDatabase.AddModuleDbContext`, `Data/Migrations/`, `Data/Seed/*.json`.
  - Folders don't change namespaces: everything is in the module's root namespace, except Stays' `Listings`/`Cities` and Identity's `External`, kept because EF's model snapshots name entity types by namespace.
- Register a new module in `Airbnb.Api/Program.cs`, `Airbnb.MigrationService/Program.cs`, the tests' `InfrastructureFixture`, and `ModuleRulesTests`.
- Cross-module calls go through `*.Contracts` projects (interfaces and records, referencing nothing of ours). A module references SharedKernel, `Airbnb.Messaging` and other modules' Contracts only; `ModuleRulesTests` checks exact assembly names.
- **Migrations:** `dotnet tool restore`, then `dotnet ef migrations add <Name> --project src/Modules/<M>/Airbnb.Modules.<M> --startup-project src/Modules/<M>/Airbnb.Modules.<M> --output-dir Data/Migrations`. The MigrationService applies them and each DbContext's `UseAsyncSeeding` puts in the seeds (`SeedData.InsertAsync`).
- **Seed data:** each module's `Data/Seed/*.json`, edited by hand (the frontend's unit tests have their own fixtures, `frontend/lib/test/fixtures`): 60 homes in 12 cities, 30 experiences, 24 services, 41 hosts and 635 reviews (the 392 of stays also rate the six categories; the `ReviewsFromStays` migration copies those into a database seeded before).
  - The files agree with each other, and the unit tests' `SeedDataTests` checks it: ratings and review counts are what the seeded reviews add up to, `listingCount` is true, no photo or review is used twice, homes pass the host form's rules, and the first 50 cover every city and category (the assistant learns them from that page).
  - A table that lacks any seed gets its whole set afresh; what users added stays. Edited rows alone don't reach an existing database: drop the Postgres volume.
- **Caching:** queries are cached through `HybridCache` with keys prefixed by the module name and tagged with the module's cache tag.

## Messaging

- **The bus:** `src/Airbnb.Messaging` (ours, over `Aspire.RabbitMQ.Client` and EF Core; spec `docs/superpowers/specs/2026-12-13-in-house-messaging-design.md`), shared with the notification and payment services. Registrations are in each app's `Program.cs` (`AddMessaging()`), a module's own in its module class (`AddReviewsMessaging`, `AddBookingsMessaging`: the DbContexts are internal).
  - **Publishing:** `db.Publish(message)` adds a row to the context's `outbox_messages` table (`modelBuilder.AddOutbox()`), committed with the next `SaveChanges`; `SaveChangesAndCommitAsync` also commits an open transaction. `OutboxRelay<T>` sends committed rows every 500 ms (`Messaging:OutboxPollInterval`), one instance at a time per outbox (an advisory lock, so events keep their order), and deletes them once the broker confirms. A message type must be registered (`PublishToExchange<T>(name, exchange)` / `PublishToQueue`).
  - **Wire format:** camelCase JSON (`MessageJson`); AMQP `type` = the message name (`booking-confirmed`), set at registration, not on the record, so Contracts stay plain; `message_id`; a `traceparent` header (spans on the `Airbnb.Messaging` source).
  - **Consuming:** a handler is an `IMessageHandler<T>` (internal is fine), resolved in its own scope per message. `Consume<T, THandler>(name, queue, bindTo, retries)`: one handler per type per queue. Exchanges are topic exchanges and a message's routing key is its name: `Consume` binds the queue to `bindTo` by each name it handles, so a queue gets only the types it consumes. A message two modules need has a queue each (`ReviewSubmitted` → `review-events` → `stays.review-submitted`, `experiences.review-submitted`). The exchanges were fanout `bookings`, `reviews` and `payments` before 2026-12-22 (an exchange can't change type, hence the new names); a broker volume from before still has them, unused. Handlers live in `Airbnb.Api/Messaging/` and reach a module through its Contracts interface.
  - **Retries:** a failure goes to `<queue>.retry.<n>` (a TTL queue that dead-letters back), then `<queue>.error` with `x-exception-type`/`x-exception-message` headers. The API retries only transient `NpgsqlException`s (100 ms, 500 ms, 2 s); the services use `RetryPolicy.Long`. Topology (exchanges, queues, bindings, retry and error queues) is declared at startup, and again for a queue deleted under a running app: its consumer, cancelled by the broker, declares it and consumes again, and a copy for a deleted retry or error queue (sent mandatory) comes back, so the queue is declared and the copy sent again before the original is acked.
  - **Delivery is at least once:** every handler must tolerate the same message twice.
  - `Messaging:Enabled=false` (`ApiFactory(withMessaging: false)`) keeps publishing rows but starts no relay, consumer or topology.
- **Audit events:** `db.Audit(action, actorId, subjectType, subjectId, details)` (`Airbnb.Messaging/AuditEvent.cs`) publishes an `AuditEvent` (`audit-event`, exchange `audit-events`) through the context's outbox, so it commits with the change it records. `PublishAuditEvents()` registers it, once per app. Identity, Stays and Bookings record theirs (actions in the spec, `docs/superpowers/specs/2026-12-25-audit-trail-design.md`); `services/audit` keeps them. `AuditListener` (tests' `Infrastructure/`) reads them off the exchange.
- **Reviews come from stays** (spec `docs/superpowers/specs/2026-12-30-airbnb-parity-design.md`): `POST /api/reviews` takes a session and a booking id. Bookings answers through `IStayHistory` (Bookings.Contracts): the guest's own booking (else 404), confirmed (409 `not_reviewable`), from its checkout day (409 `stay_not_finished`) to 14 days after (409 `review_window_closed`), once (a unique index on `BookingId`, 409 `already_reviewed`). The author's name is the session's. A stay review rates six categories besides its stars; `GET /api/reviews/summary` adds them up (stars, category averages, `ReviewMentions` topics) and `GET /api/reviews/mine` lists the caller's. Experience reviews wait for experience bookings: until then only the seeds have them.
- The review command doesn't use a handler: `SubmitReview` adds the review and `db.Publish(new ReviewSubmitted(…))` (one transaction).
- Consumers apply a review once per review id: `SharedKernel.Persistence.ReviewStatistics.ApplyOnceAsync` records it in the module's `applied_reviews` table and runs one atomic `UPDATE` in the same transaction, then the module invalidates its cache tag. The stored `Rating` is the unrounded average (`HasRatingPrecision()`); the DTO projections round it to 2 decimals. Raw SQL quotes the PascalCase column names (`"ReviewCount"`).
- **Broker:** the AppHost picks it with `Messaging:Broker` (`LavinMQ` by default via `CommunityToolkit.Aspire.Hosting.LavinMQ`, which binds host ports 5672/15672; or `RabbitMQ`; anything else fails at startup), always as the resource and connection `messaging`, so the apps (`AddMessaging()`: plain AMQP 0-9-1) never know which. A data volume keeps waiting messages (retries, error queues) when the container is replaced. `MessagingBrokerTests` check the switch and the volume.

## Integration tests

- `ApiFactory` plus the assembly-wide `InfrastructureFixture`: one Testcontainers Postgres, Redis, AMQP broker, Azurite and Kafka per test run, started in sequence, with every module migrated and seeded once.
- The broker is the AppHost's (`cloudamqp/lavinmq`, or RabbitMQ when `MESSAGING_BROKER=RabbitMQ`), readiness by port 5672: the default log check hangs when the host and Docker VM clocks disagree.
- `new ApiFactory(infrastructure, postgresConnectionString: …, withMessaging: false)` is for tests that point the API at a dead database.
- Write tests use subjects no read test asserts on (never `l1`/`e1`). The host listings they create (`HostListingRequests`: Lisbon, 120 a night, 4 guests) stay in the shared database, after the 60 seeds in the search, so read tests assert on the seeds only.

## AppHost

- **Project:** plain `Microsoft.NET.Sdk` with `Aspire.Hosting.AppHost`. Projects are added by path (`AddDotnetProject`, `AddAzureFunctionsProject(name, path)`, no `ProjectReference`s), and DCP and the dashboard come from the Aspire CLI's bundle, so `aspire run`, the smoke test and CI's `apphost` job need the CLI (17.0.2) installed. The csproj sets `ASPIRE_SUPPRESS_CLI_RUN_HOOK`, so `dotnet run` and Visual Studio's F5 start the AppHost itself instead of `cmd /C aspire.cmd run` (which VS can't debug).
- **Layout** (`src/Airbnb.AppHost`): two files, like Aspire's own templates:
  - `AppHost.cs`: every resource, top to bottom (backing services, shared secrets, payments, audit, chat + gateway, the API, the photo processor, the frontend, the assistant, notifications, sign-in, then the run-mode-only Umami and k6). `isCluster` (publish mode) switches what can't run on the local cluster (below).
  - `Extensions.cs`: what isn't a resource. `Conventions`: `AddGeneratedKey`, `AsHttpApi` (health check + Scalar link), `WithAdminCommand` (a POST dashboard command with the key in `X-Admin-Key`, or the header the service names). `LocalCluster`: the local Kubernetes ports and publisher fixes, and the `Job` workload.
- **Explicit start:** pgweb, Kafka UI, Mongo Express, Open WebUI, Keycloak, Umami and `dab` wait for their Start button (`WithExplicitStart`, pinned by `ExplicitStartTests`), so `aspire run` starts only what the app needs; the smoke test starts Keycloak itself. Nothing `WaitFor`s them. The Kubernetes publisher ignores it.
- **Frontend:** `AddNextJsApp`: `next dev` under `aspire run`, a standalone image (`output: "standalone"`, `frontend/.dockerignore`, Node 24) in the cluster; port 3000.
- **APIs:** the API runs on its `http` launch profile only. Every HTTP API (`api`, `payments`, `payment-provider`, `audit`, `chat`, `notifications`, `assistant`) serves `/openapi/v1.json` and Scalar at `/scalar` in Development, and its dashboard link opens `/scalar` (`AsHttpApi`). Browser URLs under `aspire run` are each endpoint's `PrimaryBrowserOrigin`.
- **Rate limits:** in run mode the AppHost sets `RateLimiting__ReadsPerMinute`, `RateLimiting__WritesPerMinute` and `RateLimiting__ViewsPerMinute` to 1000000 on the API, because all k6 traffic shares one IP (and all the smoke test's, loopback), and the stress and breakpoint tests look for the API's limit, not the limiter's.
- **Database MCP for Claude:** the `dab` resource (Data API builder 2.1.7, `src/Airbnb.AppHost/dab-config.json`, run mode only) serves, once started from the dashboard (`aspire resource dab start`), a read-only MCP endpoint over the `airbnb` database at `http://localhost:5050/mcp`, which the root `.mcp.json` names `airbnb-db`. PostgreSQL has no auto-discovery of tables in DAB yet, so a new table is listed in `dab-config.json` by hand.
- **Smoke test:** `tests/Airbnb.AppHost.Tests` starts the whole AppHost, so it needs Docker and port 3000 free; CI runs it in its own `apphost` job. It also runs the browser suite (`frontend/e2e`, on Playwright's Chromium: `npx playwright install chromium` once) against the frontend it started, with `E2E_BASE_URL`, `E2E_API_URL` (the API, where the suite makes its accounts and listings) and `E2E_KEYCLOAK` (Keycloak is up, so the SSO test runs).

## Local Kubernetes

`aspire deploy`, wrapped by `deploy-local.ps1`, which refuses any kubectl context but `docker-desktop` and starts the `airbnb-registry` container (`registry:2`, localhost:5001) the images are pushed to. `Aspire.Hosting.Kubernetes` generates a Helm chart (into `src/Airbnb.AppHost/aspire-output`, gitignored; release and namespace `airbnb`; parameter values in `~/.aspire/deployments`). Ports clash with `aspire run`: run one at a time. Teardown: `kubectl delete namespace airbnb` (the PVCs and their data go too).
- **What can't run there:** `IsLocalCluster()` (= publish mode) switches it:
  - Azurite as a plain container with a generated account key and a `blobs` connection string (no Azure account to provision)
  - the photo processor as a plain project (the Functions SDK picks the `azure-functions/dotnet-isolated` base image)
  - Keycloak built from `Realms/Dockerfile` with the realm baked in, `KC_HTTP_ENABLED` and `KC_HOSTNAME` (Aspire publishes it in production mode)
  - k6 left out (bind mounts)
- **Fixes for the publisher:**
  - every container volume becomes a PVC (`UsePersistentVolumes`; its own names have dots, which Kubernetes refuses)
  - migrations run as a `Job` in the release, one per revision (`migrations-job-<revision>`, deleted 10 minutes after it finishes; `RunsOnceOnLocalCluster`, `Job` subclasses `Workload`, since the publisher only models Deployments and StatefulSets). Not a post-install hook, which would wait for the API to be ready, and the API needs the migrations first.
  - probe schemes are upper-cased (`WithKubernetesProbeSchemes`: the publisher writes `http`, Kubernetes wants `HTTP`)
  - `deploy-local.ps1` deletes `aspire-output` first (deploy never removes a template the AppHost stopped making)
  - a Job pulls the Ollama model, and the assistant gets `Aspire__OllamaSharp__Endpoint`/`SelectedModel` because the publisher renames `ConnectionStrings__assistant-model` to `…assistant_model`
- **Browser-facing services** are LoadBalancers, which Docker Desktop opens on localhost: frontend 3000, gateway 5000, Keycloak 8080, Mailpit 8025, the Aspire dashboard 18888 (`OnLocalClusterPort` checks the port is the endpoint's). So the browser URLs services hand out (`frontendUrl`/`gatewayUrl` in `AppHost.cs`: OAuth redirects, email links, the chat hub) are fixed there.
- **Keycloak** is `http://kubernetes.docker.internal:8080` for both the browser (Docker Desktop's hosts entry, 127.0.0.1) and the API pod (a host alias to Docker Desktop's host gateway, 192.168.65.254), since the API requires the discovery issuer to equal its authority.
- **Start order and probes:** services start in any order there and restart until their dependencies answer. Each HTTP API's pod has readiness on `/health` and liveness on `/alive` (restart after 5 minutes without an answer, long enough for a slow start) (`WithHttpProbe` in `AsHttpApi`), so ServiceDefaults maps both endpoints in every environment (they answer only `Healthy`/`Unhealthy`, and no LoadBalancer routes to them).

## Identity

- `users` + `sessions` in the `identity` schema; passwords hashed by `PasswordHasher<T>`; opaque bearer tokens stored as SHA-256 (7-day fixed expiry). The `Session` auth scheme sets `ClaimTypes.NameIdentifier` = user id: protect an endpoint with `.RequireAuthorization()`.
- Endpoints: POST `/api/auth/register|login|logout`, GET `/api/auth/me`.
- **Audit trail:** registering, signing in and out, and connecting or removing a provider record `account.*` audit events (subject `user`), sign-ins with the method (`password` or the provider key) and the client IP (`SessionStore.ClientIp`). Failed sign-ins aren't recorded: Login answers a wrong password and an unknown email alike, in the same time. `GET /api/auth/activity` (session required; mapped only when `Audit:ServiceKey` is set) returns the caller's last 20 from the audit service (named `HttpClient` `audit`, `https+http://audit`, `X-Service-Key`), or 503 when it can't answer.
- A per-email failed-login throttle (`LoginThrottle`, in-memory per API instance: 10 attempts per email per 15 minutes, reserved atomically before the password check so a concurrent burst gets no more than 10 guesses; unknown emails count; a success resets it) backs up the IP rate limiter, which a spoofed `X-Forwarded-For` can evade.
- **Chat tokens:** `POST /api/auth/chat-token` (session required; mapped only when `Identity:ChatToken:SigningKey` is set, and a key under 32 characters fails at startup) signs a 10-minute HS256 JWT: `iss` `airbnb-identity`, `aud` `chat`, `sub`, `name`. It claims its own rate-limit bucket (`RateLimitBucket.ChatTokens`, `RateLimiting:ChatTokensPerMinute`, default 120), since every chat page and reconnect fetches a token; Next passes a 429 on as a 429. The chat service validates it (`services/chat/CLAUDE.md`).

### External sign-in (`External/`)

- Google (OIDC), GitHub (OAuth 2.0 + REST API) and enterprise SSO connections (generic OIDC by email domain), configured under `Identity:External`: `RedirectBaseUrl` (= the frontend's `/api/auth/callback`), `Google`/`GitHub` `ClientId`+`ClientSecret`, `Sso:<id>` with `Name`, `Domains`, `Authority`, client credentials, `RequireHttpsMetadata`. A provider is on when its credentials are set, and bad settings fail at startup. Provider keys are `google`, `github`, `sso-<id>`.
- Tables `external_logins` (PK provider+subject, unique user+provider) and `external_login_flows` (single-use, 10 minutes, found by the SHA-256 of the flow id; state, nonce and PKCE verifier stay server-side).
- ID tokens are validated with `Microsoft.IdentityModel` (asymmetric algorithms, issuer, audience, lifetime on `TimeProvider`, nonce).
- A trusted email links to an existing account only when that account's `EmailVerifiedAt` is set; password registrations never are, so they get `account_exists` and connect from Login & security instead.
- Endpoints: `GET /api/auth/providers`, `POST /api/auth/external/start|callback`, `GET /api/auth/connections`, `DELETE /api/auth/connections/{provider}` (never the last way in).
- Provider calls use the named `HttpClient` `identity-external`; `ExternalLoginTests` swaps its handler for `FakeIdentityProviders` (Google, GitHub, Acme). The ServiceDefaults resilience handler doesn't retry POSTs, so a code exchange is never replayed.
- **Keycloak:** the AppHost runs it on Start (`Aspire.Hosting.Keycloak`) as Acme Corp's identity provider: realm `src/Airbnb.AppHost/Realms/acme-realm.json` (users `alex@acme.test` and `sam@acme.test`, password `acme-demo`), client secret from the generated parameter `sso-acme-client-secret`. The realm file reads `${ACME_CLIENT_SECRET}` and `${ACME_REDIRECT_URI}` (localhost plus the frontend's port, since the testing builder randomizes ports). The browser suite's SSO test (run by the AppHost smoke test, which starts Keycloak) signs alex in through Keycloak's real login form.
- Google/GitHub reach the API only when `Identity:Google|GitHub:ClientId|ClientSecret` are in the AppHost's user secrets.

## Operator reads (`/api/admin`)

- GETs for the admin console (`admin/CLAUDE.md`): `/api/admin/listings` (Stays); `/bookings` (`checkIn` for a day's arrivals), `/stays` (`from`, `to`: every confirmed stay with a night in the range, at most 92 nights, for nights booked per room and city) and `/income` (Bookings); and `/accounts` (Identity), each in its module's `Features/Admin*`. Mapped by `Program.cs` in one group behind `RequireAdminKey` (`Airbnb.SharedKernel/AdminKey.cs`: header `X-Admin-Key` = `Admin:Key`, fixed-time compare; 401 when wrong, 404 when the API has no key). The AppHost gives the API and the console the same `admin-api-key` parameter.
- They're in their own OpenAPI document, `admin` (`/openapi/admin.json`), not the frontend's: `AdminContractTests` compares it with `admin/web/src/api/api.openapi.json`, rewrites that file and fails when they differ (then `npm run api:generate` in `admin/web`).

## Bookings

- `bookings` schema; statuses `pending|confirmed|declined|cancelled`. A `btree_gist` exclusion constraint refuses overlapping pending or confirmed stays (`[CheckIn, CheckOut)`, `23P01` → 409).
- Prices come from Stays via `IListingLookup.FindForBookingAsync`, seed and host listings alike; an unlisted listing takes no bookings. `BookingRefusal` holds the listing rules that booking and the quote share (guests, the minimum stay), so a quote never offers what booking would refuse. `BookingPricing` takes the weekly or monthly discount off the nights (a negative line after them, stored as `Discount`), then adds cleaning and the 14% service fee on the discounted nights.
- `GET /api/bookings/{id}` adds `arrival` (address and check-in instructions) to a confirmed booking only.
- Guest name/email are snapshots.
- Endpoints: `POST /api/bookings`, `GET /api/bookings/mine|hosting|{id}`, `POST /api/bookings/{id}/cancel`, public `GET /api/bookings/availability?listingId=`, public `GET /api/listings/{id}/quote?checkIn&checkOut&guests` (`{listingId, title, checkIn, checkOut, nights, available, priceBreakdown}`, uncached: the reservation card and the assistant read it).
- **Events** (the notification and payment services consume them): Bookings publishes `BookingConfirmed` / `BookingCancelled` (`Airbnb.Modules.Bookings.Contracts`, named `booking-confirmed` / `booking-cancelled` in `BookingsModule.AddBookingsMessaging`, camelCase JSON) through the Bookings outbox to the exchange `booking-events`. The booking stores `ListingTitle` (from `ListingBookingInfo.Title`). `BookingEventsTests` bind a throwaway queue to `booking-events` by `#`.
- **Audit trail:** `booking.requested` (by the guest), `booking.released` (a refused card or the payment service down, with the reason), `booking.confirmed` / `booking.declined` (the payment's outcome) and `booking.cancelled` (by the guest, `from` pending or confirmed), each with the change it records. The payment service records `payment.refunded` (subject the booking).

### Payments (the booking side)

The payment service itself: `services/payments/CLAUDE.md`.
- `POST /api/bookings` needs a `card` (`{ number, expMonth, expYear, cvc }`, passed through, never stored). Bookings saves the booking `pending`, then `Payments/PaymentsClient` charges it: named `HttpClient` `payments` (`http://payments`), header `X-Service-Key` = `Payments:ServiceKey`, `Bookings:Payments:AttemptTimeout` (default 4 s), 3 attempts (the POST is retried since the booking id is the idempotency key). The answer decides:
  - 201 → confirmed + `booking-confirmed` (outbox)
  - 402 → `declined` (`code` `card_declined`/`insufficient_funds`)
  - 400 → `invalid_card`, and the pending row is deleted
  - 401/403 (the two sides disagree on the key) → 503, and the pending row is deleted
  - 202 (the provider is processing it) or no answer → 202 pending
- The API refuses to start without `Payments:ServiceKey` (`ApiFactory` sets it).
- The payment service's `payment-succeeded` / `payment-declined` events (exchange `payment-events`, the API's queue `bookings.payments`, handlers in `Airbnb.Api/Messaging/PaymentOutcomeHandlers.cs` → `IBookingPayments` in Bookings' Contracts) confirm or decline a pending booking and leave any other as it is.
- Any exception from a payment call counts as no answer, not only `HttpRequestException`: the resilience handler gives up with Polly's own types (`PaymentOutageTests`).
- `Payments/PaymentReconciler` is the backup for events that never arrive (`Bookings:Payments:ReconcileInterval` 2 minutes, `ReconcilerEnabled`, off in `ApiFactory`). It settles pending bookings: succeeded or disputed → confirm, declined/voided/refunded → decline, 404 after 2 minutes → decline, unknown after 15 → void then decline.
- `Booking.Status` is an EF concurrency token, so the request, the event and the reconciler can't each settle one booking.
- Cancelling a pending booking voids first (503 if the service is down) and publishes nothing. A cancel whose save loses to a confirm starts over in a fresh scope (the old outbox still holds its unsent event) and cancels the now-confirmed booking.
- Cancel conflicts carry `code` `trip_started` | `payment_declined` | `booking_changed`; the frontend reads only `trip_started` as "already started".
- **Tests:** booking tests charge through `FakePaymentService` (the `payments` client's primary handler, from `BookingRequests.Factory`; its `Processing` card answers 202); `PaymentFlowTests` run the reconciler with a `MutableTimeProvider`; `PaymentEventsTests` publish the payment events to the `payment-events` exchange.

## Host listings and wishlists

Spec: `docs/superpowers/specs/2026-12-22-backend-owns-host-data-design.md`.
- **Host listings** are rows of `stays.listings`: ids `hl-` + a version-7 GUID (which sorts by creation), `IsListed`, `CityId`. `HostListings` (session required; someone else's listing is a 404): `GET /api/host/listings` (mine, newest first, any status), `GET /{id}`, `POST` (201), `PUT /{id}` (keeps the status), `PATCH /{id}/status` `{status: listed|unlisted}`.
  - How the stay works: check-in from/until and checkout by (hours), smoking, events, quiet hours (both or neither), a 1–30 night minimum, weekly (7–27 nights) and monthly (28+) discounts in whole percents up to 50, and a neighborhood text. The street address and check-in instructions are private: `ListingDto.Projection` leaves them out (null, so not serialized), and only the host's own endpoints (`HostProjection`) and a confirmed booking's `arrival` (`IListingLookup.FindArrivalAsync`) carry them.
  - The rules (`HostListings.Rules`) and the choices (`HostListingOptions`: twelve cities with coordinates, property types, categories, amenities, the rooms a photo can show) mirror the frontend's host form; this copy decides. Photos (1 to 20) are Unsplash gallery URLs or `/api/photos/<32 hex>` uploads, with `photoRooms` beside them naming each one's room or "" (the seeds' are labeled by eye).
  - The map pin is the city's center moved by up to ±0.02°, kept until the city changes. Writes clear the `stays` cache tag.
  - Search leaves unlisted listings out and puts host listings after the seeds, oldest first; `GET /api/listings/{id}` serves any status. `ListingDto` has `status` and, for host listings, `cityId`.
  - A first listing gives its host a profile: `IHostProfiles.EnsureAsync` (`Airbnb.Modules.Hosts.Contracts`) inserts a `hosts.hosts` row if there's none (default avatar, not a superhost, response rate 100, joined this year) and drops a cached 404.
- **Wishlists** (`Airbnb.Modules.Wishlists`, schema `wishlists`, no Contracts): one table, a list's listings in a `text[]`. Session required, every query scoped by the caller: `GET /api/wishlists` (newest first), `POST` `{name, listingId?}` (201; the name trimmed, 1–50 characters), `GET /{id}`, `POST /{id}/listings` `{listingId}` (saving twice changes nothing), `DELETE /saved/{listingId}` (out of every list, 204). The listing must exist (`IListingLookup.ExistsAsync`).

## Photo uploads (Media)

Spec: `docs/superpowers/specs/2026-10-22-host-photo-uploads-design.md`. The Media module has no database; its state is blob storage (`Aspire.Azure.Storage.Blobs`, connection `blobs`).
- Originals go to `photo-uploads/{id}` with `ownerid` metadata. The `photo-processor` function (`src/Airbnb.Functions`, isolated worker, `[BlobTrigger("photo-uploads/{id}", Connection = "blobs")]`, SkiaSharp) writes `photos/{id}.webp` or sets `status=rejected` + `reason` on the original.
- Names live in `Airbnb.Modules.Media.Contracts.PhotoStorage`; containers are created on first use. Status is derived (WebP exists → ready, rejected mark → rejected, else pending).
- Endpoints: `POST /api/photos` (multipart `file`, ≤ 10 MB, JPEG/PNG/WebP by magic bytes; 413 `photo_too_large`, 415 `photo_unsupported_type`), owner-only `GET /api/photos/{id}`, public `GET /api/photos/{id}/image` (cached for a year).
- The function builds with the `Azure.Functions.Sdk` MSBuild SDK (its version is in the root `global.json`); `dotnet run` starts it with Core Tools' `func start`.
- The AppHost runs Azurite (`AddAzureStorage("storage").RunAsEmulator()`) and the function (`AddAzureFunctionsProject`, needs Core Tools; CI's `apphost` job installs them).
- **Tests:** integration tests add an Azurite Testcontainer (readiness by the blob port, like the broker and Kafka: its log check hung runs when the clocks disagreed) and test `PhotoJob` directly (`Airbnb.Api.Tests` references the Functions project under `extern alias functions`, since both define `Program`); the smoke test uploads a photo and waits for `ready`.

## Listing views over Kafka (Insights)

Spec: `docs/superpowers/specs/2026-10-28-listing-views-kafka-design.md`. The Insights module has no Contracts project.
- **Recording:** `POST /api/listings/{id}/views` (ids `l<digits>` or `hl-<guid>`, else 404; own rate-limit bucket via `SharedKernel.RateLimitBucket.Views`, `RateLimiting:ViewsPerMinute`, default 120) produces `{listingId, viewedAt}` keyed by listing id to the `listing-views` topic (3 partitions, `retention.ms=-1`, created at startup by `ListingViewsTopic`) through `Aspire.Confluent.Kafka` (connection `kafka`, idempotent producer, fire-and-forget, 202). The producer has tracing off, so records carry no `traceparent`.
- **Counting:** `ListingViewsProjection` (consumer group `insights-listing-views`, auto-commit off) batches 500 messages / 1 s and writes `insights.listing_daily_views` plus `insights.consumer_offsets` in one transaction: exactly once.
  - Partitions start from the stored offsets (the assign handler retries that read until the database answers); revoke flushes, loss drops the batch.
  - A failed write is never retried from memory: the batch is dropped and owned partitions rewound to their stored offsets, since a failed commit may have landed.
  - Kafka's committed offsets are only for Kafka UI's lag.
- **Reading:** `GET /api/listings/{id}/views` → `{listingId, last7Days, previous7Days}` (HybridCache 5 s + tag `insights`).
- **Rebuild:** `POST /api/insights/rebuild` (header `X-Admin-Key` = `Insights:AdminKey`; 404 without a key, 503 when the projection is off) wipes counts and offsets (re-requested on failure) and rewinds to the start; single API instance only. The AppHost exposes it as the **Rebuild view stats** command (`insights-admin-key` parameter).
- **Tests:** `Insights:Projection:Enabled` (default true) is false in `ApiFactory`; `ListingViewsTests` turn it on and run in sequence. `ListingViewsProjectionTests` drive the projection with `ProjectionHarness` (a fake `IConsumer` that calls the rebalance handlers inside `Consume`/`Close`, a database per test, an EF interceptor that fails commits before or after they land). Integration tests run `confluentinc/cp-kafka` (KRaft, readiness by port 9092: log checks fail when the host and Docker clocks disagree).
- The AppHost runs Kafka (persistent, data volume) and Kafka UI (on Start); k6's guests post a view per listing.

## Web analytics

Under `aspire run` the AppHost runs Umami on Start (`CommunityToolkit.Aspire.Hosting.Umami`, database `umamidb` on the shared Postgres; login admin / umami) and gives the frontend `UMAMI_URL`, plus `UMAMI_WEBSITE_ID` once `Umami:WebsiteId` is in the AppHost's user secrets (the id of the site added in Umami). The root layout loads `<UMAMI_URL>/script.js` only when both are set (never in the cluster; the e2e browsers block it); Umami counts the client-side navigations itself.

## Load tests (k6)

- The AppHost's k6 resources (`CommunityToolkit.Aspire.Hosting.k6`, `WithScript` without vus/duration so the scripts' scenarios apply, `WithExplicitStart`, which `ExplicitStartTests` pins; its `WithK6OtlpEnvironment` doesn't reach k6 2.x, so no OTLP), one `AddK6Test` each: `k6` runs `perf/k6/load.js` (bind-mounted) against the API, and its children `k6-<test>` run `perf/k6/<test>.js`. `k6-chat` also gets `GATEWAY_URL`, `CHAT_URL` and `CHAT_SERVICE_KEY`.
- `perf/k6/lib/api.js`: `signIn` (in `setup()` only, as the login throttle is per email: login, register on a 401; password from the `k6-user-password` parameter, a `CreateDefaultPasswordParameter` so it persists in user secrets), `call` (a named, checked request with its expected statuses), `catalog()` (the seeded listings only, ids `l<digits>`, so the load never touches what people created) and `perTag` (thresholds). `lib/journeys.js`: `guest`, `explorer`, `member` and `visitor` (70/20/10), and `ENDPOINTS`, every request name. Members share `k6@perf.test` and its "k6 saves" wishlist and check statuses only: a save loads, changes and saves the list, so two at once can lose one.
- Spike and soak tag each visit's requests with the part of the run it starts in (`exec.vu.metrics.tags.window`, from the time since `setup()`).
- Bookings: stays 10 to 20 years ahead, every booking read back and cancelled (a declined one can't be); the racers `http.batch` ten identical requests (`batchPerHost`) and count extra winners in `double_bookings`.
- Chat: SignalR's JSON protocol over `k6/websockets` (handshake, `Send` invocations, pings, `\x1e`-separated). The chat token goes in an `Authorization` header, which the hub reads when there's no `access_token`, so it stays out of the URL k6 tags metrics with.
- **Report:** `handleSummary` (`summary(test, title)` in `perf/k6/report.js`) replaces k6's summary: a per-endpoint table in the log and `perf/k6/reports/<test>.html` (gitignored, also written as `index.html`), beside `<test>-dashboard.html` (`K6_WEB_DASHBOARD_EXPORT`; runs under ~30 s skip it, so the smoke test has none). Rows come from the thresholds' submetrics: endpoints (`http_req_duration{name:…}`, so a new request name goes in `ENDPOINTS`), scenarios, parts of the run (`window`), and every other metric with a threshold. The `k6-report` nginx container (child of `k6`) serves that folder, linked from each test as **Last report**; a test's `dashboard` endpoint is the live web dashboard while it runs.
- k6 times requests on the wall clock, so when the Docker VM's clock jumps (it has flipped by ~70 s) a request reads as longer than the run: the report flags such maxima instead of reading them as stalls.
