using Airbnb.Messaging;
using Airbnb.Notifications.Broadcasts;
using Airbnb.Notifications.Contracts;
using Airbnb.Notifications.Data;
using Airbnb.Notifications.Email;
using Airbnb.Notifications.Handlers;
using Airbnb.Notifications.Reminders;
using Microsoft.EntityFrameworkCore;
using Scalar.AspNetCore;

// The notification service (docs/superpowers/specs/2026-10-28-notification-service-design.md): booking events in from
// the broker, emails out through SMTP. It never calls the monolith; everything it needs travels in the events. It also
// broadcasts announcements to every open page as Server-Sent Events (/events).
var builder = WebApplication.CreateBuilder(args);

builder.AddServiceDefaults();
builder.Services.AddOpenApi();
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<SmtpEmailSender>();
builder.Services.AddHostedService<DueReminderSweep>();
builder.Services.AddSingleton<BroadcastHub>();
builder.Services.AddSingleton(new NotificationsSettings(new Uri(builder.Configuration["Notifications:FrontendUrl"]
    ?? throw new InvalidOperationException("Notifications:FrontendUrl is required: the emails link to the site"))));

// Its own database. No retrying execution strategy: handlers open their own transactions.
builder.AddNpgsqlDbContext<NotificationsDbContext>("notificationsdb", settings => settings.DisableRetry = true);

// Its own queue, bound to the monolith's "booking-events" exchange: the monolith doesn't know this service exists.
// camelCase JSON and the message names are the whole contract with it. Hiccups get quick retries; a longer SMTP or
// database outage gets retries minutes apart (RetryPolicy.Long), so an email is delayed rather than dropped. Each
// failed attempt rolls its claim back, so a retry never sends twice.
builder.AddMessaging()
    .Consume<BookingConfirmed, BookingConfirmedHandler>("booking-confirmed", "notifications.bookings", bindTo: "booking-events", RetryPolicy.Long)
    .Consume<BookingCancelled, BookingCancelledHandler>("booking-cancelled", "notifications.bookings", bindTo: "booking-events", RetryPolicy.Long);

var app = builder.Build();

await using (var scope = app.Services.CreateAsyncScope())
{
    await scope.ServiceProvider.GetRequiredService<NotificationsDbContext>().Database.MigrateAsync();
}

app.UseDefaultExceptionHandler();
app.MapDefaultEndpoints();

// The API reference: /scalar (the dashboard links there), over /openapi/v1.json.
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.MapScalarApiReference();
}

app.MapSendDue();
app.MapBroadcasts();

await app.RunAsync();
