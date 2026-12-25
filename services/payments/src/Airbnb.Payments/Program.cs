using Airbnb.Messaging;
using Airbnb.Payments.Api;
using Airbnb.Payments.Contracts;
using Airbnb.Payments.Data;
using Airbnb.Payments.Handlers;
using Airbnb.Payments.Provider;
using Airbnb.Payments.Webhooks;
using Microsoft.EntityFrameworkCore;
using Scalar.AspNetCore;

// The payment service (docs/superpowers/specs/2026-10-28-payment-service-design.md, and
// 2026-11-05-payment-webhooks-design.md): the monolith charges, reads and voids payments over HTTP; cancellations
// arrive as events and are refunded. The charges themselves go to the payment provider, which reports outcomes by
// webhook; each outcome is announced on the "payment-events" exchange.
var builder = WebApplication.CreateBuilder(args);

// Bad settings fail at startup: without them nothing can be charged, or no webhook trusted.
string[] requiredSettings = ["Payments:ProviderKey", "Payments:WebhookSecret"];
var missing = requiredSettings.FirstOrDefault(k => string.IsNullOrEmpty(builder.Configuration[k]));
if (missing is not null)
{
    throw new InvalidOperationException($"{missing} is required");
}

builder.AddServiceDefaults();
builder.Services.AddOpenApi();
builder.Services.AddSingleton(TimeProvider.System);
// An Aspire service-discovery name: https when the provider offers it, else http.
builder.Services.AddHttpClient(ProviderClient.Name, client => client.BaseAddress = new Uri(ProviderClient.BaseUrl));
builder.Services.AddSingleton<ProviderClient>();

// Its own database. No retrying execution strategy: the charge's claim/update steps must each run once.
builder.AddNpgsqlDbContext<PaymentsDbContext>("paymentsdb", settings => settings.DisableRetry = true);

// Messaging (backend/src/Airbnb.Messaging, the "messaging" AMQP connection). A payment's status change and its event
// commit together (the outbox). Outcomes go to the "payment-events" exchange for whoever listens (the monolith's
// Bookings); cancellations arrive on this service's own queue on the monolith's "booking-events" exchange. A void's
// RefundPayment commits with the void and waits on the payments.refunds queue until the provider has refunded. A refund
// is recorded for the audit trail ("audit-events", services/audit).
builder.AddMessaging()
    .AddOutbox<PaymentsDbContext>()
    .PublishAuditEvents()
    .PublishToExchange<PaymentSucceeded>("payment-succeeded", "payment-events")
    .PublishToExchange<PaymentDeclined>("payment-declined", "payment-events")
    .PublishToQueue<RefundPayment>("refund-payment", "payments.refunds")
    .Consume<BookingCancelled, BookingCancelledRefund>("booking-cancelled", "payments.bookings", bindTo: "booking-events", RetryPolicy.Long)
    .Consume<RefundPayment, RefundPaymentHandler>("refund-payment", "payments.refunds", bindTo: null, RetryPolicy.Long);

var app = builder.Build();

await using (var scope = app.Services.CreateAsyncScope())
{
    await scope.ServiceProvider.GetRequiredService<PaymentsDbContext>().Database.MigrateAsync();
}

app.UseDefaultExceptionHandler();
app.MapDefaultEndpoints();

// The API reference: /scalar (the dashboard links there), over /openapi/v1.json.
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.MapScalarApiReference();
}

app.MapPayments();
app.MapProviderWebhooks();

await app.RunAsync();
