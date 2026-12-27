# Audit service

Keeps the audit trail: who did what to which thing, and when, append-only. Spec: `docs/superpowers/specs/2026-12-25-audit-trail-design.md`.

Its own solution (`Airbnb.Audit.slnx`); the SDK, build settings and package versions come from the repo root, and it shares only `backend/src/Airbnb.ServiceDefaults` and the bus (`backend/src/Airbnb.Messaging`). The backend's AppHost runs it. Tests: `dotnet test` from `services/audit` (Testcontainers: Postgres, LavinMQ).

## Recording

- Every app records its own facts: `db.Audit(action, actorId, subjectType, subjectId, details)` (`Airbnb.Messaging/AuditEvent.cs`) adds an `AuditEvent` to the context's outbox, committed with the change. Apps that audit call `PublishAuditEvents()` once. The catalogue of actions is in the spec.
- The service listens on `audit.events`, bound to the `audit-events` exchange by `audit-event`, with `RetryPolicy.Long` (retry queues `audit.events.retry.<n>`, then `audit.events.error`).
- `AuditDbContext.RecordAsync` inserts with `ON CONFLICT ("Id") DO NOTHING`: the event's id makes a redelivery harmless. Times are stored as UTC.
- `audit_entries` (database `audit`, connection `auditdb`, migrated at startup) refuses `UPDATE`, `DELETE` and `TRUNCATE` (triggers from the first migration), whoever connects. Tests therefore never clean it: each uses subjects of its own.
- Details are a few strings chosen by the publisher: never secrets, tokens, card data or emails.

## Reading

- `GET /entries?subjectType&subjectId&actorId&action&before&limit`: newest first (by `occurredAt`, then id), every given filter must match, `limit` 1–200 (default 50, else 400), `before` an `occurredAt` to page back from.
- `GET /entries/daily?from&to&timeZone`: how many of each action on each local day of the time zone (IANA, default UTC), counted by the database, for the admin console's chart. 400 unless `from` < `to`, the range is at most 400 days and the zone is known.
- Both are in the service's OpenAPI document, which `AuditContractTests` compares with `admin/web/src/api/audit.openapi.json` (rewrites it and fails when it changed).
- Header `X-Service-Key` = `Audit:ServiceKey` (fixed-time compare; 401 when wrong, 404 when the service has no key). The API has it for a guest's own activity (`GET /api/auth/activity`, `backend/CLAUDE.md`, Identity); operators read the trail in Scalar (`/scalar`) with the `audit-service-key` parameter from the dashboard.
