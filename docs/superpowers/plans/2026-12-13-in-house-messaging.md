# In-house Messaging Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace Wolverine in the API, notifications and payments with `backend/src/Airbnb.Messaging`: an EF Core outbox, a relay, and RabbitMQ consumers with delayed retries and error queues.

**Architecture:** Publishers add an `OutboxMessage` row in their own DbContext transaction; `OutboxRelay<TDbContext>` sends committed rows with publisher confirms and deletes them. `MessageConsumer`s read one queue each, dispatch by the AMQP `type` property to DI-resolved `IMessageHandler<T>`s, ack after the handler returns, and park failures in TTL retry queues that dead-letter back, then in `<queue>.error`. Topology is declared at startup before consumers start.

**Tech Stack:** .NET 11, `Aspire.RabbitMQ.Client` (RabbitMQ.Client 7, async API), EF Core 11 + Npgsql, xUnit v3, Testcontainers (existing fixtures).

**Spec:** `docs/superpowers/specs/2026-12-13-in-house-messaging-design.md`

## Global Constraints

- No `WolverineFx.*` package anywhere when done; remove the Roslyn pin (`Microsoft.CodeAnalysis`, `Microsoft.CodeAnalysis.Scripting` in `Directory.Packages.props`) if `dotnet nuget why` shows nothing else needs it.
- Package versions only in `Directory.Packages.props`. Warnings are errors; xUnit tests pass `TestContext.Current.CancellationToken`.
- Wire format unchanged: camelCase System.Text.Json body; AMQP `type` = message name; `message_id` = new GUID; `content_type` = `application/json`; persistent delivery; header `traceparent`.
- Names, exchanges and queues (exact):
  - `review-submitted` (`ReviewSubmitted`) → fanout exchange `reviews`; queues `stays.review-submitted`, `experiences.review-submitted`
  - `booking-confirmed`, `booking-cancelled` → fanout exchange `bookings`; queues `notifications.bookings`, `payments.bookings` (cancelled only)
  - `payment-succeeded`, `payment-declined` → fanout exchange `payments`; queue `bookings.payments`
  - `refund-payment` (`RefundPayment`) → queue `payments.refunds` (default exchange)
- Retries: `RetryPolicy.Long` = 1 s, 3 s, 10 s, 1 min, 5 min, 30 min, any exception (notifications, payments). API = 100 ms, 500 ms, 2 s, only `NpgsqlException { IsTransient: true }`; anything else goes straight to the error queue.
- Queues durable, not exclusive, not auto-delete, no arguments (main queues); exchanges fanout + durable.
- Never log message bodies (guest emails); log message id, name, queue.
- Columns are PascalCase (repo convention); quote them in raw SQL.

## Review Focus

- **Broker down at publish time** → rows stay in the outbox and go out once it's back; the request still succeeds. Test in Task 1.
- **Handler throws on every attempt** → exactly `Delays.Count` retries, then one copy in `<queue>.error`, original acked (no hot loop). Test in Task 2.
- **Unknown `type`, or a body that doesn't deserialize** → straight to `<queue>.error`, consumer keeps running. Test in Task 2.
- **App restarts with rows in the outbox / messages in retry queues** → nothing lost (rows re-read; TTL queues are broker-side). Covered by the relay test reading rows a previous relay never sent (Task 1).
- **A message published right after startup** (the old flaky `Payment_declined_declines_a_pending_booking`) → the queue already exists because topology is declared before the host is ready. Run that test class 5× in Task 6.

---

### Task 1: `Airbnb.Messaging`: registration, outbox, relay

**Files:**
- Create: `backend/src/Airbnb.Messaging/Airbnb.Messaging.csproj` (refs `Aspire.RabbitMQ.Client`, `Microsoft.EntityFrameworkCore.Relational`; add `Aspire.RabbitMQ.Client` 17.0.1 to `Directory.Packages.props`), add it to `Airbnb.slnx` under `/backend/src/`
- Create: `backend/src/Airbnb.Messaging/MessagingBuilder.cs`, `MessageRegistry.cs`, `Outbox.cs` (entity + `AddOutbox` + `Publish`), `OutboxRelay.cs`, `MessageJson.cs`
- Test: `backend/tests/Airbnb.Api.Tests/Messaging/OutboxTests.cs` (+ `MessagingTestHost.cs`: a test `DbContext` with `AddOutbox()`, created with `EnsureCreatedAsync` in a fresh database on `InfrastructureFixture`'s Postgres, and a `Host.CreateApplicationBuilder()` with `ConnectionStrings:messaging` = the fixture's broker)

**Interfaces:**
- Produces:
  - `public static MessagingBuilder AddMessaging(this IHostApplicationBuilder builder, string connectionName = "messaging")`: calls `builder.AddRabbitMQClient(connectionName)`; when `Messaging:Enabled` is `false` (default `true`) registers the registry only (publishing still writes rows) and no hosted services.
  - `MessagingBuilder PublishToExchange<T>(string name, string exchange)`, `MessagingBuilder PublishToQueue<T>(string name, string queue)` (exchange `""`, routing key = queue).
  - `MessagingBuilder AddOutbox<TDbContext>() where TDbContext : DbContext` → hosts `OutboxRelay<TDbContext>`.
  - `public static void AddOutbox(this ModelBuilder modelBuilder)` → `OutboxMessage` in table `outbox_messages` (default schema): `Guid Id`, `string Exchange`, `string RoutingKey`, `string Name`, `string Body`, `string? TraceParent`, `DateTimeOffset CreatedAt`.
  - `public static void Publish<T>(this DbContext db, T message) where T : notnull`: finds `MessageRegistry` through `db.GetService<IDbContextOptions>().FindExtension<CoreOptionsExtension>()?.ApplicationServiceProvider`; throws `InvalidOperationException` for an unregistered type or a context not created by DI; adds the row (body via `MessageJson.Options`, camelCase).
  - `MessageRegistry` throws at registration for one name on two types or one type under two names.

- [ ] **Step 1: Write the failing tests** in `OutboxTests`:
  - `Publish_commits_the_row_with_the_data`: add an entity + `Publish(new TestMessage("a"))`, save → 1 row with `Name == "test-message"`, `Exchange == "test-exchange"`.
  - `Publish_rolls_back_with_the_data`: same inside a transaction that's rolled back → 0 rows.
  - `Publish_of_an_unregistered_type_throws`: `Assert.Throws<InvalidOperationException>`.
  - `Relay_sends_committed_rows_and_deletes_them`: bind a throwaway queue to `test-exchange`, start the host, save one published row → the queue gets a message with `BasicProperties.Type == "test-message"`, `ContentType == "application/json"`, body `{"value":"a"}` within 5 s; `outbox_messages` empty.
  - `Relay_leaves_rows_while_the_broker_is_unreachable`: host with `ConnectionStrings:messaging` pointing at a closed port → after 2 s the row is still there and the host hasn't crashed.
- [ ] **Step 2: Run** `dotnet test --project tests/Airbnb.Api.Tests --filter-class "Airbnb.Api.Tests.Messaging.OutboxTests"` from `backend/` → fails to compile (types missing).
- [ ] **Step 3: Implement.** Relay loop, every `Messaging:OutboxPollInterval` (default 500 ms): new scope → `TDbContext`; transaction; `Set<OutboxMessage>().FromSqlRaw($"SELECT * FROM \"{schema}\".outbox_messages ORDER BY \"CreatedAt\" LIMIT 100 FOR UPDATE SKIP LOCKED")` (schema from the entity type's `GetSchema()`); one channel created with publisher confirmations + tracking enabled; `BasicPublishAsync` each (persistent, `type`, `message_id` = row id, `traceparent` header when set; awaited = confirmed); remove the sent rows; commit. Any exception: log a warning (no body), roll back, wait for the next tick.
- [ ] **Step 4: Run** the class → 5 passed.
- [ ] **Step 5: Commit** `feat: Airbnb.Messaging outbox and relay`

### Task 2: Consumers, retries, error queues, topology

**Files:**
- Create: `backend/src/Airbnb.Messaging/IMessageHandler.cs`, `RetryPolicy.cs`, `Topology.cs` (hosted, declares everything), `MessageConsumer.cs`
- Modify: `MessagingBuilder.cs` (add `Consume`)
- Test: `backend/tests/Airbnb.Api.Tests/Messaging/ConsumerTests.cs`

**Interfaces:**
- Consumes: `MessagingBuilder`, `MessageJson`, `MessageRegistry` from Task 1.
- Produces:
  - `public interface IMessageHandler<in T> { Task HandleAsync(T message, CancellationToken cancellationToken); }`
  - `public sealed record RetryPolicy(IReadOnlyList<TimeSpan> Delays, Func<Exception, bool> ShouldRetry)` with `public static RetryPolicy Long` (values in Global Constraints, `_ => true`).
  - `MessagingBuilder Consume<T, THandler>(string name, string queue, string? bindTo, RetryPolicy retries) where THandler : class, IMessageHandler<T>`: registers `THandler` scoped; several types may share a queue but must pass the same `RetryPolicy` instance (else throw); a queue's types each have one handler.
  - Topology names: retry queue `<queue>.retry.<n>` (n from 1) with `x-message-ttl` = delay ms, `x-dead-letter-exchange` = `""`, `x-dead-letter-routing-key` = `<queue>`; error queue `<queue>.error`; headers `x-attempt` (int, attempts so far), `x-exception-type`, `x-exception-message`.
  - Hosted-service order: `Topology` registered before relays and consumers, so declarations finish in `StartAsync` before anything publishes or consumes.

- [ ] **Step 1: Write the failing tests** (handlers record calls in a singleton; test `RetryPolicy` with delays 100 ms, 200 ms):
  - `Handler_gets_the_message_and_it_is_acked`: publish to the bound exchange → handler called once with the value; queue empty after.
  - `Failing_handler_is_retried_on_schedule_then_parked`: handler always throws → called 3 times (1 + 2 retries), then `<queue>.error` holds 1 message with `x-exception-type` set; main and retry queues empty.
  - `Handler_that_recovers_is_not_parked`: throws once, then succeeds → called twice; error queue empty.
  - `Non_retryable_exception_goes_straight_to_the_error_queue`: policy `ShouldRetry = _ => false` → called once, 1 in error queue.
  - `Unknown_type_or_bad_body_goes_to_the_error_queue`: publish `type = "nope"`, then a registered type with body `not json` → both in the error queue; a valid message after them is still handled.
  - `Registering_two_policies_for_one_queue_throws`.
- [ ] **Step 2: Run** `--filter-class "Airbnb.Api.Tests.Messaging.ConsumerTests"` → compile failure.
- [ ] **Step 3: Implement.** `MessageConsumer` (one per queue): channel with prefetch 10, `AsyncEventingBasicConsumer`, manual ack. Per delivery: look up `type` → (CLR type, handler); deserialize; new scope; `HandleAsync`. On exception: attempt = `x-attempt` + 1; if `ShouldRetry` and attempt ≤ `Delays.Count` → publish a copy (same properties, `x-attempt` = attempt) to `<queue>.retry.<attempt>` via the default exchange, log a warning; else publish to `<queue>.error` with the exception headers, log an error. Then ack the original. Unknown type / deserialization failure → error queue directly.
- [ ] **Step 4: Run** the class → 6 passed; rerun Task 1's class → still green.
- [ ] **Step 5: Commit** `feat: Airbnb.Messaging consumers with retries and error queues`

### Task 3: Tracing

**Files:**
- Create: `backend/src/Airbnb.Messaging/MessagingTelemetry.cs` (`public static class MessagingTelemetry { public const string SourceName = "Airbnb.Messaging"; }` + the `ActivitySource`)
- Modify: `Outbox.cs` (store `Activity.Current?.Id` as `TraceParent`), `OutboxRelay.cs` (producer span `"{name} publish"`), `MessageConsumer.cs` (consumer span `"{name} process"`, parent from the `traceparent` header), `backend/src/Airbnb.ServiceDefaults/Extensions.cs:65` (`.AddSource("Wolverine")` → `.AddSource(MessagingTelemetry.SourceName)`; ServiceDefaults must not reference Airbnb.Messaging, so use the string literal `"Airbnb.Messaging"` there)
- Test: `ConsumerTests.Handler_runs_in_the_publishers_trace`

- [ ] **Step 1: Test:** with an `ActivityListener` on `Airbnb.Messaging`, publish inside an `Activity` started by the test → the handler's `Activity.Current.TraceId` equals the test activity's `TraceId`.
- [ ] **Step 2: Run** → fails (different trace).
- [ ] **Step 3: Implement** as listed under Files.
- [ ] **Step 4: Run** `ConsumerTests` and `OutboxTests` → all pass.
- [ ] **Step 5: Commit** `feat: messages carry their trace`

### Task 4: Payment service on Airbnb.Messaging

**Files:**
- Modify: `services/payments/src/Airbnb.Payments/Airbnb.Payments.csproj` (drop Wolverine refs, add `..\..\..\..\backend\src\Airbnb.Messaging\Airbnb.Messaging.csproj`), `Program.cs` (replace `UseWolverine`), `Data/PaymentsDbContext.cs` (`modelBuilder.AddOutbox()`), `Data/Settlement.cs`, `Api/PaymentEndpoints.cs`, `Webhooks/WebhookEndpoint.cs` (`IDbContextOutbox<PaymentsDbContext>` → `PaymentsDbContext`; `outbox.PublishAsync(x)` → `db.Publish(x)`; flush calls → `SaveChangesAsync`), `Handlers/Refunds.cs` (`RefundHandler` → two `internal sealed` classes implementing `IMessageHandler<BookingCancelled>` / `IMessageHandler<RefundPayment>`, same body), `Contracts/*.cs` (drop `[MessageIdentity]`)
- Create: migration `AddOutbox` in `Data/Migrations` (outbox table + `migrationBuilder.Sql("DROP SCHEMA IF EXISTS wolverine CASCADE;")`)
- Modify tests' comments only where they name Wolverine (`PaymentsFixture.cs`, `PaymentEventsListener.cs`)

Registrations in `Program.cs`:
```csharp
builder.AddMessaging()
    .AddOutbox<PaymentsDbContext>()
    .PublishToExchange<PaymentSucceeded>("payment-succeeded", "payments")
    .PublishToExchange<PaymentDeclined>("payment-declined", "payments")
    .PublishToQueue<RefundPayment>("refund-payment", "payments.refunds")
    .Consume<BookingCancelled, BookingCancelledRefund>("booking-cancelled", "payments.bookings", bindTo: "bookings", RetryPolicy.Long)
    .Consume<RefundPayment, RefundPaymentHandler>("refund-payment", "payments.refunds", bindTo: null, RetryPolicy.Long);
```

- [ ] **Step 1:** Make the changes; `dotnet ef migrations add AddOutbox` from `services/payments` (`--project src/Airbnb.Payments --startup-project src/Airbnb.Payments --output-dir Data/Migrations`).
- [ ] **Step 2: Run** `dotnet test` from `services/payments` → both test projects pass (66 + 22), unchanged tests.
- [ ] **Step 3: Commit** `refactor: the payment service on Airbnb.Messaging`

### Task 5: Notification service on Airbnb.Messaging

**Files:**
- Modify: `services/notifications/src/Airbnb.Notifications/Airbnb.Notifications.csproj`, `Program.cs`, `Handlers/BookingEmailHandlers.cs` (`BookingConfirmedHandler`/`BookingCancelledHandler` → `internal sealed` classes implementing `IMessageHandler<…>` with constructor-injected `NotificationsDbContext`, `SmtpEmailSender`, `NotificationsSettings`, `TimeProvider`; bodies unchanged), `Contracts/*.cs` (drop attributes), `CLAUDE.md` comment-level references to Wolverine
- Create: migration `DropWolverine` (`DROP SCHEMA IF EXISTS wolverine CASCADE;` only; this service publishes nothing, so no outbox)

Registrations:
```csharp
builder.AddMessaging()
    .Consume<BookingConfirmed, BookingConfirmedHandler>("booking-confirmed", "notifications.bookings", bindTo: "bookings", RetryPolicy.Long)
    .Consume<BookingCancelled, BookingCancelledHandler>("booking-cancelled", "notifications.bookings", bindTo: "bookings", RetryPolicy.Long);
```

- [ ] **Step 1:** Make the changes, add the migration.
- [ ] **Step 2: Run** `dotnet test` from `services/notifications` → 25 passed.
- [ ] **Step 3: Commit** `refactor: the notification service on Airbnb.Messaging`

### Task 6: The API on Airbnb.Messaging

**Files:**
- Modify: `backend/src/Airbnb.Api/Program.cs` (replace `UseWolverine`), `Airbnb.Api.csproj`, `Messaging/StaysReviewSubmittedHandler.cs`, `Messaging/ExperiencesReviewSubmittedHandler.cs`, `Messaging/PaymentOutcomeHandlers.cs` (→ `internal sealed` `IMessageHandler<T>` classes; the `PaymentSucceeded`/`PaymentDeclined` records lose `[MessageIdentity]`)
- Modify Reviews: `Airbnb.Modules.Reviews.csproj` (+Messaging ref, −Wolverine), `Data/ReviewsDbContext.cs` (`AddOutbox()`), `Features/SubmitReview/SubmitReview.Handler.cs` (`db.Publish`, `SaveChangesAsync`)
- Modify Bookings: `Airbnb.Modules.Bookings.csproj`, `Airbnb.Modules.Bookings.Contracts.csproj` (−Wolverine), `Contracts/BookingConfirmed.cs`, `BookingCancelled.cs` (drop attributes), `Data/BookingsDbContext.cs` (`AddOutbox()`), `Features/CreateBooking/CreateBooking.Handler.cs`, `Features/CancelBooking/CancelBooking.Handler.cs` + `.Endpoint.cs`, `Integration/BookingPayments.cs`, `Payments/PaymentOutcomes.cs`, `Payments/PaymentReconciler.cs` (`IDbContextOutbox<BookingsDbContext>` → `BookingsDbContext`; `outbox.DbContext` → the context; keep every concurrency catch as it is)
- Create: migrations `AddOutbox` in Reviews and Bookings (Bookings' also runs `DROP SCHEMA IF EXISTS wolverine CASCADE;`)
- Modify tests: `Infrastructure/ApiFactory.cs` (Wolverine disabling → `Messaging:Enabled=false` setting for `withMessaging: false`), `Reviews/ReviewMessagingTopologyTests.cs` (rewrite, below), `backend/tests/Airbnb.ArchitectureTests/ModuleRulesTests.cs:71` (also allow `"Airbnb.Messaging"`)

Registrations:
```csharp
var transient = new RetryPolicy([TimeSpan.FromMilliseconds(100), TimeSpan.FromMilliseconds(500), TimeSpan.FromSeconds(2)],
    exception => exception is NpgsqlException { IsTransient: true });
builder.AddMessaging()
    .AddReviewsMessaging()   // ReviewsModule: AddOutbox<ReviewsDbContext>() + PublishToExchange<ReviewSubmitted>("review-submitted", "reviews")
    .AddBookingsMessaging()  // BookingsModule: AddOutbox<BookingsDbContext>() + booking-confirmed / booking-cancelled to "bookings"
    .Consume<ReviewSubmitted, StaysReviewSubmittedHandler>("review-submitted", "stays.review-submitted", bindTo: "reviews", transient)
    .Consume<ReviewSubmitted, ExperiencesReviewSubmittedHandler>("review-submitted", "experiences.review-submitted", bindTo: "reviews", transient)
    .Consume<PaymentSucceeded, PaymentSucceededHandler>("payment-succeeded", "bookings.payments", bindTo: "payments", transient)
    .Consume<PaymentDeclined, PaymentDeclinedHandler>("payment-declined", "bookings.payments", bindTo: "payments", transient);
```
The module DbContexts are `internal`, so each module class gets `public static MessagingBuilder AddReviewsMessaging(this MessagingBuilder messaging)` / `AddBookingsMessaging` (in `ReviewsModule.cs` / `BookingsModule.cs`) holding its outbox and publish registrations.

- [ ] **Step 1: Rewrite `ReviewMessagingTopologyTests`** as `Each_rating_handler_has_its_own_durable_queue`: start the factory, then `QueueDeclarePassiveAsync` on `stays.review-submitted` and `experiences.review-submitted` succeeds for both, and `ExchangeDeclarePassiveAsync("reviews")` succeeds → fails before the switch (no such queues).
- [ ] **Step 2:** Make the changes above and the migrations (`dotnet ef migrations add AddOutbox` per backend/CLAUDE.md's command).
- [ ] **Step 3: Run** `dotnet test --project tests/Airbnb.Api.Tests` and `--project tests/Airbnb.ArchitectureTests` and `--project tests/Airbnb.UnitTests` from `backend/` → all pass (215 + new messaging tests, 26, 143).
- [ ] **Step 4: Run** `--filter-class "Airbnb.Api.Tests.Bookings.PaymentEventsTests"` 5 times → 5 × 3 passed.
- [ ] **Step 5: Commit** `refactor: the API on Airbnb.Messaging`

### Task 7: Remove Wolverine, docs, full verification

**Files:**
- Modify: `Directory.Packages.props` (remove the Messaging label's `WolverineFx.*` lines; remove the Roslyn group if `dotnet nuget why Airbnb.slnx Microsoft.CodeAnalysis` finds no other user), `backend/CLAUDE.md` (Messaging section: the bus, registrations in `Program.cs`, handlers must be idempotent, retry/error queue names; drop the public-handler/`AlwaysUseServiceLocationFor` notes), `services/notifications/CLAUDE.md`, `services/payments/CLAUDE.md` (Wolverine mentions), `backend/src/Airbnb.AppHost/AppHost.cs` (broker comment: "Wolverine's AMQP broker" → "the AMQP broker")
- Check: `git grep -n -i wolverine -- ':!docs' ':!**/Migrations/**'` returns nothing

- [ ] **Step 1:** Make the changes; run the grep → no hits.
- [ ] **Step 2: Run** `dotnet build Airbnb.slnx --artifacts-path ci/.local/artifacts/all` → 0 warnings, 0 errors.
- [ ] **Step 3: Run** `sh ci/local-ci.sh --apphost` (stack stopped, port 3000 free) → `local CI passed`.
- [ ] **Step 4: Commit** `chore: drop Wolverine`
