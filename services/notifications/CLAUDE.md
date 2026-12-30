# Notification service

Emails guests when a booking is confirmed or cancelled, reminds them to review the morning after check-out, and streams the site's announcements. Spec: `docs/superpowers/specs/2026-10-28-notification-service-design.md`.

Its own solution (`Airbnb.Notifications.slnx`); the SDK, build settings and package versions come from the repo root, and it shares only `backend/src/Airbnb.ServiceDefaults`. The backend's AppHost runs it. Tests: `dotnet test` from `services/notifications` (Testcontainers: Postgres, LavinMQ, Mailpit).

## Booking emails

- The backend's Bookings module publishes `booking-confirmed` / `booking-cancelled` to the exchange `booking-events`, routed by name (`backend/CLAUDE.md`, Bookings). The service has its own copies of both records and listens on `notifications.bookings` bound to `booking-events` by both names (`Airbnb.Messaging`, registered in `Program.cs`; its database is the AppHost resource `notificationsdb`).
- It claims each email in `sent_emails` with `INSERT … ON CONFLICT DO NOTHING` inside the handler's transaction before sending with MailKit to the `mailpit` connection (`Endpoint=smtp://…`).
- It records the review reminder in `pending_reminders` (due check-out + 1 day 10:00 UTC, in the same transaction; a cancellation marks it), which `DueReminderSweep` sends once due, linking to the trip page (where its guest writes the review) (`Notifications:ReminderSweepInterval`, default 1 minute).
- A reminder whose address can't get email (unparsable, or the server's 5xx for the recipient) is given up: logged, and its claim kept. Any other refusal skips that one until the next sweep; an outage stops the sweep and leaves all of them waiting.
- Retries (`RetryPolicy.Long`): 1 s, 3 s, 10 s, 1/5/30 minutes (retry queues `notifications.bookings.retry.<n>`), then `notifications.bookings.error`. Delivery is at least once: the claim makes a repeat harmless.
- `POST /reminders/send-due` (`X-Admin-Key` = `Notifications:AdminKey`, 404 without one) sends every waiting reminder; the AppHost exposes it as **Send due reminders now**.

## Broadcasts (`Broadcasts/`)

- `GET /events` is a Server-Sent Events stream (`TypedResults.ServerSentEvents`) of `broadcast` events (`{ id, text, sentAt }`, the id also the event id: Unix milliseconds, always rising), with a `ping` after `Notifications:HeartbeatInterval` of quiet (default 30 s; Next's fetch drops a body silent for 5 minutes).
- A page that opens gets the last 20 first as `recent` events (its history), while a reconnect gets the ones after its `Last-Event-ID` as `broadcast` (news it missed).
- `BroadcastHub` (a singleton, in memory, so one instance) gives each stream a 16-slot channel that drops its oldest when a page reads slowly; past `Notifications:MaxListeners` (1000) new streams get 503.
- `POST /broadcasts` (`X-Admin-Key` via `AdminKey.Check`, shared with send-due; `{ text }` trimmed, 1–500 characters, else 400 `invalid_message`) → `{ id, sentAt, listeners }`. The AppHost exposes it as **Broadcast a message** with a Message argument (CLI: `aspire resource notifications broadcast --message "…"`) and gives the frontend `NOTIFICATIONS_HTTP`.
- The frontend's side (the relay route, the bell, the toast): `frontend/CLAUDE.md`, Announcements.

## Code and tests

- Handlers implement `IMessageHandler<T>` (internal, constructor-injected, one scope per message).
- The AppHost smoke test books `l14` and finds the email in Mailpit.
