# Audit trail service

## Why

The app changes things that matter (accounts, sign-ins, listings, bookings, money), but nothing records who changed
what, and when, in one place. The logs have some of it, scattered over services, and they don't keep it. An audit
trail answers "what happened to booking X?", "who changed this listing?" and, for a guest, "was that sign-in me?".

The user asked for "the audit trail service feature" and left every decision to me; the calls below are mine.

## Goals

- A new service, `services/audit`, that keeps an append-only record of who did what to which thing, and when.
- Every entry is recorded with the change that caused it: committed in the same transaction (each module's outbox),
  so the trail never misses a committed change and never records one that rolled back.
- Guests see their own account's activity (sign-ins, connected accounts) on Login & security.
- Operators read any subject's trail from the service's API (Scalar, with the service key).

## Non-goals

- Field-level before/after values (the trail names the fields that changed, not their contents).
- Tamper evidence against someone with database access (a hash chain). The table refuses updates and deletes, which
  stops the app's own code; add a chain when the trail has to stand up against a database administrator.
- Retention and purging (entries are kept), export, an operator UI, recording reads.
- Failed sign-ins: recording them would make a wrong password for a real account slower than one for an unknown email,
  undoing the login's equal-time defence. The API's logs keep them, with trace ids.
- Reviews (anonymous: no actor), wishlists and photo uploads (personal, low audit value).

## Approaches considered

- **A. Map existing domain events in the audit service.** It would bind to `booking-events`, `payment-events` and so on
  and translate each event. No publisher changes, but those events carry no actor (who did it), carry guest emails the
  trail shouldn't copy, and sign-ins and listing changes publish nothing at all.
- **B. Each module records its own audit facts through its outbox (chosen).** One message type, `AuditEvent`, published
  next to the change by whoever owns the data. The publisher knows the actor and chooses the few non-sensitive details;
  the audit service is a generic sink that never changes when a new action is audited.
- **C. Request-level audit (middleware logging every write request).** Automatic coverage, but no meaning ("POST
  /api/bookings 201"), no actor for sign-ins, and fire-and-forget, so entries can be lost.

## Design

### The message (`backend/src/Airbnb.Messaging/AuditEvent.cs`)

```csharp
public sealed record AuditEvent(Guid Id, string Action, string? ActorId, string SubjectType, string SubjectId,
    DateTimeOffset OccurredAt, string? TraceId, IReadOnlyDictionary<string, string> Details);
```

- In `Airbnb.Messaging` because it is the one project every publisher (the API's modules, payments) and the audit
  service already share. Name `audit-event`, exchange `audit-events` (topic, like the others).
- `db.Audit(action, actorId, subjectType, subjectId, details?)` adds it to the context's outbox: `Id` a version-7 GUID
  (the consumer's idempotency key), `OccurredAt` now, `TraceId` the current activity's trace id (an operator jumps from
  an entry to its trace in the dashboard).
- `MessagingBuilder.PublishAuditEvents()` registers the route; each app that audits calls it once.
- Details are a few strings, never secrets, card data, tokens or emails.

### What is recorded

| Action | Actor | Subject | Details | Recorded in |
|---|---|---|---|---|
| `account.registered` | the user | `user` | `method` | `Register` (password), external `CreateAccount` (provider key) |
| `account.signed-in` | the user | `user` | `method`, `ip` | `SessionStore.StartAsync`: every sign-in goes through it |
| `account.signed-out` | the user | `user` | | `Logout` (only when it ended a session) |
| `account.connection-added` | the user | `user` | `method` | external `Connect` and `ConnectAndSignIn` |
| `account.connection-removed` | the user | `user` | `method` | `RemoveConnection` |
| `listing.created` | the host | `listing` | `title` | `HostListings.CreateAsync` |
| `listing.updated` | the host | `listing` | `changed` (property names) | `HostListings.UpdateAsync`, only when something changed |
| `listing.listed` / `listing.unlisted` | the host | `listing` | | `HostListings.SetStatusAsync`, only on a change |
| `booking.requested` | the guest | `booking` | `listingId`, `checkIn`, `checkOut`, `guests`, `total` | `CreateBooking`, with the pending row |
| `booking.confirmed` / `booking.declined` | none (the payment decided) | `booking` | | `PaymentOutcomes`: the request, the payment events and the reconciler all settle through it |
| `booking.released` | none | `booking` | `reason` (`invalid_card`, `payments_unavailable`) | `CreateBooking.ReleaseAsync` |
| `booking.cancelled` | the guest | `booking` | `from` (`pending`, `confirmed`) | `CancelBooking` |
| `payment.refunded` | none | `booking` | | payments' `Refunds`, only when the status flips |

`method` is `password` or a provider key (`google`, `github`, `sso-<id>`). `ip` is the browser's address (the API's
forwarded-for handling), the usual detail of a security log.

### The service (`services/audit`, project `Airbnb.Audit`)

- Its own Postgres database (`audit`, AppHost resource `auditdb`), one table `audit_entries`: the event's fields plus
  `RecordedAt`. Indexes on (subject type, subject id) and on actor, each with time.
- **Append-only:** a migration adds a trigger that raises on `UPDATE`, `DELETE` and `TRUNCATE`.
- **Consuming:** queue `audit.events` bound to `audit-events` by `audit-event`, `RetryPolicy.Long`. The handler inserts
  with `ON CONFLICT ("Id") DO NOTHING`, so a redelivered event is stored once.
- **Reading:** `GET /entries?subjectType&subjectId&actorId&action&before&limit` (all optional filters, ANDed; newest
  first; `limit` 1–200, default 50; `before` an `occurredAt` cursor). Header `X-Service-Key` = `Audit:ServiceKey`,
  compared in fixed time; 401 for a wrong key, 404 when the service has none.
- Migrates its database at startup, like notifications. Scalar at `/scalar` in Development.

### Guests: Login & security

- `GET /api/auth/activity` (Identity, session required): the last 20 entries about the caller's account (subject
  `user` = the caller), from the audit service through a named `HttpClient` `audit` (`https+http://audit`, header
  `X-Service-Key`). Mapped only when `Audit:ServiceKey` is set. The audit service failing → 503 with a message.
- Returns `{ action, occurredAt, method?, ip? }` per entry.
- The page shows a "Recent activity" section: "Logged in with Google", "Connected GitHub", time, IP. A failure shows
  "Your recent activity isn't available right now." and the rest of the page as usual.
- Built as: the section streams in under its own `Suspense` boundary, so the page never waits for the audit service;
  times are in UTC (the server doesn't know the visitor's time zone); actions the page doesn't know are left out.

### AppHost

- `auditdb` on the shared Postgres, the `audit` project with the messaging reference, generated parameter
  `audit-service-key` given to it and to the API (`Audit__ServiceKey`), the API referencing it for service discovery.
  The API doesn't wait for it: activity is optional.
- The smoke test checks the chain end to end: its signed-in user's activity lists the sign-in.

### Delivery guarantees

At least once (the bus), stored once (the event id). Events published before the audit service's queue first exists
(the very first start of a fresh broker) have nowhere to go and are dropped, as they are for notifications; the queue
lives on in the broker's volume afterwards.

## Costs

- Two more outbox relays in the API (Identity, Stays): two more 500 ms polls, so a little more idle tracing (the
  idle-trace item of the 2026-12-19 audit).
- A sign-in now commits one more row (the outbox), in the same transaction as the session.

## Build order

1. Bus: `AuditEvent`, `db.Audit`, `PublishAuditEvents`.
2. The audit service and its tests.
3. Identity: outbox, audit calls, `GET /api/auth/activity`.
4. Stays: outbox, audit calls.
5. Bookings: audit calls.
6. Payments: refunds.
7. AppHost wiring and the smoke test.
8. Frontend: Login & security's Recent activity.
9. CI, docs.
