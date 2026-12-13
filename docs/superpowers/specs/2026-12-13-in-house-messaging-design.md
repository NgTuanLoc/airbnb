# In-house messaging: replacing Wolverine

## Why

MassTransit went commercial in 2025. Wolverine is MIT today, but its owner (JasperFx) sells paid add-ons, and the user
doesn't want the app's messaging to depend on a library whose licence can change. Goal: our own small event bus, built
only on Microsoft's and RabbitMQ's own (Apache/MIT) client libraries, that does exactly what this app uses Wolverine
for and nothing more. The Wolverine version stays on the `wolverine` branch.

## Goals

- Remove every `WolverineFx.*` package from the repo (and with it the runtime code generation and the Roslyn 5.9.0
  pin in `Directory.Packages.props`, which exist only for Wolverine's runtime compiler).
- Keep every flow working as it does today: same events, same exchanges and queue names for the cross-service
  traffic, same retry behaviour, events committed with the data that caused them.
- Keep the wire format, so the tests that publish or listen on the broker keep working unchanged.

## Non-goals

- A general-purpose library: no sagas, no request/reply, no scheduling API, no other transports, no plugin points.
  It serves this repo's three apps.
- Running Wolverine and the new bus side by side. Everything switches in one branch (the apps deploy together, and
  local data is disposable); no interop with Wolverine nodes.
- A duplicate-blocking inbox (see "Delivery guarantees").

## Anti-goals

- Losing an event that was committed (a rating update, an email, a payment outcome, a refund).
- Code nobody can follow: the whole bus should read in one sitting (target: under ~800 lines, plus tests).

## Approaches considered

- **A. Keep Wolverine pinned at 6.67.1.** MIT releases stay MIT, so no work now, but the app is then stuck on an
  aging version and the migration happens later, under pressure.
- **B. Our own event bus in a shared project (chosen).** Removes the licence risk instead of moving it; the parts we
  need (outbox, relay, consumers with retries) are small and well understood.
- **C. Another open-source library (CAP, Rebus).** Less code than B, but the same kind of risk.

The user chose B, and asked to keep the Wolverine version on its own branch.

## What exists today (what the bus must cover)

| App | Publishes (through an EF Core outbox) | Consumes |
|---|---|---|
| API | `review-submitted` (Reviews), `booking-confirmed` / `booking-cancelled` (Bookings) to fanout exchange `bookings` | `review-submitted` (Stays' and Experiences' rating handlers, each on its own), `payment-succeeded` / `payment-declined` on queue `bookings.payments` bound to exchange `payments` |
| notifications | nothing | `booking-confirmed` / `booking-cancelled` on `notifications.bookings` bound to `bookings` |
| payments | `payment-succeeded` / `payment-declined` to fanout exchange `payments`; `RefundPayment` (a durable local queue today) | `booking-cancelled` on `payments.bookings` bound to `bookings`; `RefundPayment` |

Retries today: the API retries transient Npgsql errors (100 ms, 500 ms, 2 s) then moves the message to an error queue;
notifications and payments retry any exception (1 s, 3 s, 10 s, then 1, 5, 30 minutes) then the error queue.

Wire format today: the body is camelCase System.Text.Json; the message's name (`booking-confirmed`, from
`[MessageIdentity]`) is AMQP's standard `type` property. `BookingEventsTests`, `PaymentEventsTests` and the payment
service's `PaymentEventsListener` publish and read exactly that.

## Design

### The project

`backend/src/Airbnb.Messaging`, a class library referenced by `Airbnb.Api`, the modules that publish (Bookings,
Reviews), `Airbnb.Notifications` and `Airbnb.Payments`. `ModuleRulesTests` allows modules to reference `Airbnb.Messaging` (infrastructure, like SharedKernel). The Contracts projects don't reference it: they reference
nothing of ours (`ModuleRulesTests`), so they lose their Wolverine attributes and become plain records. Not in
`ServiceDefaults`, so chat and assistant don't take RabbitMQ and EF Core dependencies they don't use. Packages:
`Aspire.RabbitMQ.Client` (the `messaging` connection, health check and tracing hooks Aspire already provides) and
EF Core relational (already used everywhere).

### Messages

- A message's name (`booking-confirmed`) is given where it's registered (`Publish<BookingConfirmed>("booking-confirmed")`,
  `Consume<BookingConfirmed, …>("booking-confirmed", …)`), replacing Wolverine's `[MessageIdentity]` attribute, so
  message records stay plain and Contracts projects stay free of references. Two types registered under one name, or
  one type under two, fail at startup.
- Bodies: System.Text.Json, camelCase (unchanged). AMQP properties: `type` = the name, `message_id` = a new GUID per
  message, `content_type` = `application/json`, persistent delivery, and a `traceparent` header (below).

### Publishing: the outbox

- Each publishing DbContext maps an `outbox_messages` table in its own schema (`modelBuilder.AddOutbox()`; added by an
  EF migration in Reviews, Bookings and Payments): id, destination (exchange or queue), name, JSON body, traceparent,
  created at.
- Code publishes with `db.Publish(message)` (an extension on the DbContext that adds a row). The row commits in the
  same `SaveChanges` / transaction as the data, which replaces `IDbContextOutbox<T>.PublishAsync` and
  `SaveChangesAndFlushMessagesAsync` (those become plain `SaveChangesAsync`). Concurrency handling in
  `PaymentOutcomes`, the cancel retry and `Settlement` stays as it is: a failed save leaves no row.
- The destination comes from registration (`Publish<BookingConfirmed>("booking-confirmed").ToExchange("bookings")`); publishing an
  unregistered type throws.
- `OutboxRelay<TDbContext>`, a background service per publishing DbContext, sends committed rows to the broker:
  in a transaction holding `pg_try_advisory_xact_lock` on the table, `SELECT … ORDER BY created_at LIMIT 100`, publish each with publisher
  confirms, delete the rows that were confirmed, commit. It polls every 500 ms (`Messaging:OutboxPollInterval`): a
  query on a nearly empty table, simpler than wiring a SaveChanges interceptor through Aspire's `AddNpgsqlDbContext`. The lock lets
  one instance relay at a time, so events keep their order with several instances (the others skip the pass; found
  when two relays on one database reordered booking-confirmed and booking-cancelled). A broker that's down leaves the rows for the next pass.

### Consuming

- A handler is a class implementing `IMessageHandler<T>` (`Task HandleAsync(T message, CancellationToken ct)`),
  registered with DI and resolved in a new scope per message, so module handlers can stay `internal` (no
  `AlwaysUseServiceLocationFor`, no public-handler rule).
- Registration names the queue, what it binds to, and the retry schedule:
  `Consume<BookingCancelled, RefundHandler>("booking-cancelled", queue: "payments.bookings", bindTo: "bookings",
  retries: Retries.Long)`.
  One handler per queue: a message two handlers need goes to a fanout exchange with one queue each (which is how
  Wolverine's `Separated` mode behaves today).
- `MessageConsumer`, a background service per queue: prefetch 10, manual acks; deserializes by the `type` property
  (an unknown type is moved to the error queue), runs the handler, then acks.
- **Retries:** on an exception the consumer republishes the message to `<queue>.retry.<n>`, a queue with
  `x-message-ttl` = the n-th delay and a dead-letter route back to `<queue>`, with an `x-attempt` header, then acks the
  original. After the last delay it goes to `<queue>.error` (with the exception's type and message in headers). TTL plus
  dead-lettering works the same on LavinMQ and RabbitMQ, survives restarts, and needs no scheduler. Schedules:
  `Retries.Transient` (API: 100 ms, 500 ms, 2 s; only for transient Npgsql exceptions, anything else goes straight to
  the error queue) and `Retries.Long` (1 s, 3 s, 10 s, 1 min, 5 min, 30 min, for any exception).
- `RefundPayment` moves from a durable local queue to a broker queue, `payments.refunds`, published through the
  payments outbox. Same durability, one mechanism.

### Topology

At startup, before consumers start and before the app serves requests, a hosted service declares every exchange
(fanout, durable), queue (durable, not exclusive, not auto-delete, no extra arguments: what Wolverine declared, so
the existing queues on a developer's persistent LavinMQ are reused), binding, retry queue and error queue. Declaring
before the app is ready also means a message published right after startup always has a queue to land in (the cause
of the flaky `Payment_declined_declines_a_pending_booking` failure is worth confirming against this).

New topology for the API's reviews: `ReviewSubmitted` goes to a fanout exchange `reviews`, with queues
`stays.review-submitted` and `experiences.review-submitted`. The old `reviews.review-submitted` queue is no longer
used.

### Delivery guarantees

At least once, end to end: the outbox row commits with the data; the relay deletes it only after the broker confirms;
the consumer acks only after the handler returns (or the message is parked in a retry or error queue). A crash
between a handler's commit and its ack redelivers the message, and every handler already tolerates that:
`ReviewStatistics.ApplyOnceAsync` (per review id), the notification claims in `sent_emails`, conditional settlement
updates, and refunds that change nothing the second time. A new handler must be idempotent too: this goes in the
backend's CLAUDE.md.

### Tracing and health

- An `ActivitySource("Airbnb.Messaging")`: the outbox row stores the current `traceparent`; the relay sends it as a
  header; the consumer starts a consumer span with it as parent. `ServiceDefaults` swaps `AddSource("Wolverine")` for
  it, so one trace still shows POST /api/reviews → outbox → broker → each rating handler.
- Logs: a warning per retry and an error per message moved to an error queue (message id, name, queue; never the body,
  which holds guest emails).

### Removing Wolverine

- Packages: all `WolverineFx.*`, and the Roslyn pin (`Microsoft.CodeAnalysis`, `Microsoft.CodeAnalysis.Scripting`) if
  nothing else needs it (check with `dotnet nuget why`).
- Each app's `UseWolverine(...)` becomes `AddMessaging(...)` with the registrations above.
- Wolverine's tables in the `wolverine` schema of the API's, notifications' and payments' databases are dropped by a
  migration in each (`DROP SCHEMA IF EXISTS wolverine CASCADE`).
- Tests: `ApiFactory` replaces `DisableAllWolverineMessagePersistence`/`DisableAllExternalWolverineTransports` with
  a `Messaging:Enabled = false` switch (no relay, no consumers, no topology) for the dead-database tests;
  `ReviewMessagingTopologyTests` is rewritten against the new topology (the exchange, one durable queue per handler);
  the other broker tests should pass as they are.
- Docs: `backend/CLAUDE.md` (Messaging), the services' CLAUDE.md files, the AppHost comment on the broker.

### Tests for the bus itself

In `Airbnb.Api.Tests` (they already run Postgres and the broker in Testcontainers), a small DbContext and message:
- an outbox row commits only with the data, and rolls back with it;
- the relay delivers, deletes the row, and leaves it when the broker is down;
- a failing handler is retried on schedule (short test delays) and lands in the error queue after the last one;
- an unknown `type` goes to the error queue;
- the traceparent flows from publisher to handler.

## Left to the builder

- Event order isn't guaranteed across retries (it isn't with Wolverine either), and no handler relies on it: the
  notification handlers already handle a cancellation overtaking its confirmation.
- The old `reviews.review-submitted` queue is left on existing brokers (unused); deleting it isn't required.

- Exact class layout inside `Airbnb.Messaging`, and where each app's registrations live.
- Whether the relay reads with raw SQL or LINQ.
- Retry and test timings, as long as production schedules match the ones above.
- Order of the work, as long as each step leaves the build green.
