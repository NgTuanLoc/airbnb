using System.Text.Json.Serialization;
using Airbnb.Audit;
using Airbnb.Audit.Data;
using Airbnb.Messaging;
using Microsoft.EntityFrameworkCore;
using Scalar.AspNetCore;

// The audit trail (docs/superpowers/specs/2026-12-25-audit-trail-design.md): each app records who did what through its
// outbox as an AuditEvent, committed with the change; this service keeps them, append-only, and answers what happened
// to a subject or what someone did. It never calls the apps that publish.
var builder = WebApplication.CreateBuilder(args);

builder.AddServiceDefaults();
// The OpenAPI document is the operator console's contract (admin/web), so it says what goes over the wire: numbers are
// only numbers (the web default also reads them from strings, which the document then allows).
builder.Services.ConfigureHttpJsonOptions(options => options.SerializerOptions.NumberHandling = JsonNumberHandling.Strict);
builder.Services.AddOpenApi();

// Its own database. No retrying execution strategy: a failed insert is retried by the bus.
builder.AddNpgsqlDbContext<AuditDbContext>("auditdb", settings => settings.DisableRetry = true);

// Its own queue on the "audit-events" exchange, where every auditing app publishes. A database outage gets retries minutes
// apart (RetryPolicy.Long), so an entry is late rather than lost.
builder.AddMessaging()
    .Consume<AuditEvent, AuditEventHandler>(AuditEvent.Name, "audit.events", bindTo: AuditEvent.Exchange, RetryPolicy.Long);

var app = builder.Build();

await using (var scope = app.Services.CreateAsyncScope())
{
    await scope.ServiceProvider.GetRequiredService<AuditDbContext>().Database.MigrateAsync();
}

app.UseDefaultExceptionHandler();
app.MapDefaultEndpoints();

// The API reference: /scalar (the dashboard links there), over /openapi/v1.json.
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.MapScalarApiReference();
}

app.MapEntries();
app.MapDailyCounts();

await app.RunAsync();
