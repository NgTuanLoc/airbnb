# Payment service

Charges a booking's card through a fake payment provider, which reports every change of a charge by signed webhook. Specs: `docs/superpowers/specs/2026-10-28-payment-service-design.md`; the provider and its webhooks: `docs/superpowers/specs/2026-11-05-payment-webhooks-design.md`.

Its own solution (`Airbnb.Payments.slnx`) with two apps: the service (`src/Airbnb.Payments`) and the fake provider (`src/Airbnb.PaymentProvider`, a stand-in for Stripe; the AppHost runs it as `payment-provider`). The SDK, build settings and package versions come from the repo root, and both share only `backend/src/Airbnb.ServiceDefaults`. Tests: `dotnet test` from `services/payments` runs both test projects (the service's, `tests/Airbnb.Payments.Tests`, with Testcontainers: Postgres, LavinMQ; the provider's, `tests/Airbnb.PaymentProvider.Tests`, in memory). The backend's side (charging on booking, the outcome events, the reconciler) is in `backend/CLAUDE.md`, Bookings.

## The service

- Table `payments` (PK `BookingId`; brand + last 4 only; statuses `processing`, `succeeded`, `declined`, `voided`, `refunded`, `disputed`).
- `POST /payments` claims a `processing` row (`INSERT … ON CONFLICT DO NOTHING`), then charges at the provider through `Provider/ProviderClient`: named client `payment-provider`, `X-Api-Key` = `Payments:ProviderKey`, 3 attempts of `Payments:ProviderAttemptTimeout` (2 s) with the booking id as the provider's idempotency key, since ServiceDefaults doesn't retry POSTs. The caller's cancellation is ignored once the claim is made. Outcomes:
  - succeeded → 201
  - declined → 402
  - processing or no answer → 202, with the payment still `processing` (the charge may exist)
  - a 4xx refusal → the claim is released and 503 `processor_error`
  - the same booking again → the stored outcome (`processing` → 202); a different amount → 409 `idempotency_conflict`
- A payment leaves `processing` only through `Data/Settlement.TrySettleAsync`: one conditional update plus `payment-succeeded` / `payment-declined` through the outbox (`db.Publish`, `Airbnb.Messaging`), so it's announced once, whichever path wins (the charge's answer, the webhook or a refresh).
- `GET /payments/{id}` refreshes a processing payment from the provider first (2 s at most): that's how lost webhooks are recovered, through the API's reconciler.
- `POST /payments/{id}/void` is one upsert: succeeded or processing → voided, and with no payment yet a `voided` row stays behind, so a late retry gets 409 `payment_voided`. It queues a `RefundPayment` (queue `payments.refunds`, through the outbox) in the same transaction.
- `RefundPayment` and `booking-cancelled` (queue `payments.bookings`) refund at the provider (`Handlers/Refunds.cs`; the provider refuses while a charge is still processing, so the message is retried: `RetryPolicy.Long`, then `<queue>.error`), then succeeded → refunded.
- `Payments:ProviderKey` and `Payments:WebhookSecret` are required at startup.

## Webhooks (`Webhooks/`)

- `POST /webhooks/provider` takes no service key. `Provider-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>">` with `Payments:WebhookSecret` (Stripe's scheme: 5-minute tolerance, any `v1` may match so a secret can rotate) is checked over the raw bytes, capped at 64 KB while reading (413), before anything parses them; 400 `invalid_signature` / `invalid_event`.
- One transaction: the event id goes into `webhook_events` (`ON CONFLICT DO NOTHING`: a repeat changes nothing), then `charge.succeeded` / `charge.failed` settle, `charge.refunded` and `charge.dispute.created` move only a succeeded payment (a dispute logs a warning), and other types are recorded and ignored.
- A late or out-of-order event finds the payment in another status and changes nothing.

## The fake provider (`src/Airbnb.PaymentProvider`)

A stand-in for Stripe, sharing nothing with the service but ServiceDefaults, in memory (one lock; a restart loses charges and pending deliveries).
- `X-Api-Key` = `Provider:ApiKey` on every endpoint:
  - `POST /charges` (one charge per `reference`; a different amount → 409)
  - `GET /charges/{reference}`
  - `POST /charges/{reference}/refund` (processing → 409 `charge_processing`; nothing taken → 200 unchanged)
  - `POST /disputes` (`{ reference }`, the guest's bank)
  - `POST /events/resend-latest`
- Test cards decide: `…0002` and `…9995` declined, `…0119` answers 500 twice per reference, `…0077` answers `processing` and succeeds after `Provider:SlowCardDelay` (10 s), anything else succeeds.
- Every change of a charge goes to `Provider:WebhookUrl` as a signed event (`{ id, type, created, data: { object: <charge> } }`), retried after `Provider:WebhookRetryDelay` (1 s) × 1, 5, 25, 125, 625 and signed afresh each attempt. Deliveries run side by side, so they can arrive out of order.
- Dashboard commands: **Resend the latest webhook** and **Dispute a payment** (a Booking id argument; CLI `aspire resource payment-provider dispute --bookingId "…"`).

## AppHost

`paymentsdb`; the `payments` project, which references and waits for `payment-provider`; secret parameters `payments-service-key` (it and the API), `payment-provider-key` and `payment-webhook-secret` (it and the provider). The provider's `Provider__WebhookUrl` is the payment service's http endpoint + `/webhooks/provider`.

## Tests

- The service's tests swap the `payment-provider` client's handler for `FakeProvider`, sign webhooks with `Integration/Webhook.cs` and listen on the `payment-events` exchange with `PaymentEventsListener`.
- The provider's tests catch its webhooks with `WebhookInbox` and move its clock with `MutableClock`.
