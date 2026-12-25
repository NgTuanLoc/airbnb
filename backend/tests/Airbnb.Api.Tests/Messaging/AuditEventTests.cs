using System.Diagnostics;
using System.Text.Json;
using Airbnb.Api.Tests.Infrastructure;
using Airbnb.Messaging;
using Microsoft.EntityFrameworkCore;

namespace Airbnb.Api.Tests.Messaging;

// db.Audit: an entry for the audit trail, added to the context's outbox like any other message.
public sealed class AuditEventTests(InfrastructureFixture infrastructure)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Audit_adds_an_audit_event_carrying_the_requests_trace_to_the_outbox()
    {
        await using var host = await MessagingTestHost.CreateAsync(infrastructure,
            (messaging, _) => messaging.AddOutbox<TestDbContext>().PublishAuditEvents());
        using var request = new Activity("request").Start();

        await host.WithDbAsync(db =>
        {
            db.Audit("account.signed-in", "usr_1", "user", "usr_1", new Dictionary<string, string> { ["method"] = "password" });
            return db.SaveChangesAsync(Ct);
        });

        var row = await host.WithDbAsync(db => db.Set<OutboxMessage>().SingleAsync(Ct));
        Assert.Equal(("audit-event", "audit-events", "audit-event"), (row.Name, row.Exchange, row.RoutingKey));
        var body = JsonDocument.Parse(row.Body).RootElement;
        Assert.Equal(7, body.GetProperty("id").GetGuid().Version);
        Assert.Equal("account.signed-in", body.GetProperty("action").GetString());
        Assert.Equal("usr_1", body.GetProperty("actorId").GetString());
        Assert.Equal(("user", "usr_1"), (body.GetProperty("subjectType").GetString(), body.GetProperty("subjectId").GetString()));
        Assert.InRange(body.GetProperty("occurredAt").GetDateTimeOffset(), DateTimeOffset.UtcNow.AddMinutes(-1), DateTimeOffset.UtcNow);
        Assert.Equal(request.TraceId.ToString(), body.GetProperty("traceId").GetString());
        Assert.Equal("""{"method":"password"}""", body.GetProperty("details").GetRawText());
    }

    [Fact]
    public async Task An_audit_event_without_details_has_an_empty_object()
    {
        await using var host = await MessagingTestHost.CreateAsync(infrastructure,
            (messaging, _) => messaging.AddOutbox<TestDbContext>().PublishAuditEvents());

        await host.WithDbAsync(db =>
        {
            db.Audit("booking.confirmed", actorId: null, "booking", "bk_1");
            return db.SaveChangesAsync(Ct);
        });

        var body = JsonDocument.Parse((await host.WithDbAsync(db => db.Set<OutboxMessage>().SingleAsync(Ct))).Body).RootElement;
        Assert.Equal(JsonValueKind.Null, body.GetProperty("actorId").ValueKind);
        Assert.Equal("{}", body.GetProperty("details").GetRawText());
    }
}
