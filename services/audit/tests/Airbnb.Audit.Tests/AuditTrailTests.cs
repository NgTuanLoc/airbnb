using System.Net;
using Airbnb.Messaging;
using Npgsql;

namespace Airbnb.Audit.Tests;

// Audit events in through the broker, the trail out through GET /entries. Every test uses subjects of its own, so tests
// never see each other's entries.
public sealed class AuditTrailTests(ServiceFixture fixture)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private static DateTimeOffset At(int minute) => new(2026, 12, 25, 10, minute, 0, TimeSpan.Zero);

    private static string NewId(string prefix) => $"{prefix}_{Guid.NewGuid():N}";

    private static AuditEvent Event(string action, string subjectId, string? actorId = null, DateTimeOffset? at = null, string subjectType = "booking") =>
        new(Guid.CreateVersion7(), action, actorId, subjectType, subjectId, at ?? At(0), TraceId: null, new Dictionary<string, string>());

    private static List<string> Actions(IEnumerable<Entry> entries) => [.. entries.Select(e => e.Action)];

    [Fact]
    public async Task An_audit_event_on_the_exchange_is_recorded()
    {
        var audit = Event("booking.cancelled", NewId("bk"), actorId: "usr_ana") with
        {
            TraceId = "0af7651916cd43dd8448eb211c80319c",
            Details = new Dictionary<string, string> { ["from"] = "confirmed" },
        };

        await fixture.PublishAsync([audit], Ct);

        var entry = Assert.Single(await fixture.WaitForEntriesAsync(audit.SubjectId, 1, Ct));
        Assert.Equal((audit.Id, "booking.cancelled", "usr_ana"), (entry.Id, entry.Action, entry.ActorId));
        Assert.Equal(("booking", audit.SubjectId), (entry.SubjectType, entry.SubjectId));
        Assert.Equal(At(0), entry.OccurredAt);
        Assert.InRange(entry.RecordedAt, DateTimeOffset.UtcNow.AddMinutes(-1), DateTimeOffset.UtcNow.AddMinutes(1));
        Assert.Equal("0af7651916cd43dd8448eb211c80319c", entry.TraceId);
        Assert.Equal(new Dictionary<string, string> { ["from"] = "confirmed" }, entry.Details);
    }

    [Fact]
    public async Task A_time_with_another_offset_is_stored_as_the_same_instant()
    {
        var audit = Event("booking.requested", NewId("bk"), at: new DateTimeOffset(2026, 12, 25, 17, 0, 0, TimeSpan.FromHours(7)));

        await fixture.PublishAsync([audit], Ct);

        Assert.Equal(At(0), Assert.Single(await fixture.WaitForEntriesAsync(audit.SubjectId, 1, Ct)).OccurredAt);
    }

    [Fact]
    public async Task A_redelivered_event_is_recorded_once()
    {
        var booking = NewId("bk");
        var confirmed = Event("booking.confirmed", booking);

        // One queue, consumed in order: once the cancellation is in, both copies of the confirmation have been handled.
        await fixture.PublishAsync([confirmed, confirmed, Event("booking.cancelled", booking, at: At(5))], Ct);

        Assert.Equal(["booking.cancelled", "booking.confirmed"], Actions(await fixture.WaitForEntriesAsync(booking, 2, Ct)));
    }

    [Fact]
    public async Task Entries_are_newest_first_and_filtered_by_subject_actor_action_limit_and_time()
    {
        var listing = NewId("hl");
        var host = NewId("usr");
        await fixture.PublishAsync([
            Event("listing.created", listing, host, At(1), "listing"),
            Event("listing.updated", listing, host, At(2), "listing"),
            Event("listing.unlisted", listing, NewId("usr"), At(3), "listing"),
            Event("account.signed-in", host, host, At(4), "user"),
        ], Ct);
        await fixture.WaitForEntriesAsync(host, 1, Ct);

        Assert.Equal(["listing.unlisted", "listing.updated", "listing.created"], Actions(await fixture.EntriesAsync($"subjectType=listing&subjectId={listing}", Ct)));
        Assert.Equal(["account.signed-in", "listing.updated", "listing.created"], Actions(await fixture.EntriesAsync($"actorId={host}", Ct)));
        Assert.Equal(["listing.updated"], Actions(await fixture.EntriesAsync($"subjectId={listing}&action=listing.updated", Ct)));
        Assert.Equal(["listing.unlisted"], Actions(await fixture.EntriesAsync($"subjectId={listing}&limit=1", Ct)));
        Assert.Equal(["listing.created"], Actions(await fixture.EntriesAsync($"subjectId={listing}&before={Uri.EscapeDataString(At(2).ToString("O"))}", Ct)));
        Assert.Empty(await fixture.EntriesAsync($"subjectType=booking&subjectId={listing}", Ct));
    }

    [Theory]
    [InlineData("0")]
    [InlineData("201")]
    public async Task A_limit_outside_1_to_200_is_refused(string limit)
    {
        using var client = fixture.Service.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Get, $"/entries?limit={limit}");
        request.Headers.Add("X-Service-Key", ServiceFixture.ServiceKey);

        using var response = await client.SendAsync(request, Ct);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Reading_takes_the_service_key()
    {
        using var client = fixture.Service.CreateClient();
        using var wrongKey = new HttpRequestMessage(HttpMethod.Get, "/entries");
        wrongKey.Headers.Add("X-Service-Key", "not-the-key");

        using var none = await client.GetAsync("/entries", Ct);
        using var wrong = await client.SendAsync(wrongKey, Ct);

        Assert.Equal(HttpStatusCode.Unauthorized, none.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, wrong.StatusCode);
    }

    [Fact]
    public async Task Without_a_configured_key_there_is_nothing_to_read()
    {
        await using var keyless = fixture.Factory(serviceKey: null);
        using var client = keyless.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Get, "/entries");
        request.Headers.Add("X-Service-Key", "");

        using var response = await client.SendAsync(request, Ct);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task The_trail_refuses_updates_deletes_and_truncation()
    {
        var audit = Event("account.signed-out", NewId("usr"), subjectType: "user");
        await fixture.PublishAsync([audit], Ct);
        await fixture.WaitForEntriesAsync(audit.SubjectId, 1, Ct);

        foreach (var sql in new[]
        {
            """UPDATE audit_entries SET "Action" = 'forged' WHERE "Id" = @id""",
            """DELETE FROM audit_entries WHERE "Id" = @id""",
            "TRUNCATE audit_entries",
        })
        {
            var refused = await Assert.ThrowsAsync<PostgresException>(() => fixture.ExecuteAsync(sql, audit.Id, Ct));
            Assert.Contains("append-only", refused.MessageText);
        }
        Assert.Equal("account.signed-out", Assert.Single(await fixture.EntriesAsync($"subjectId={audit.SubjectId}", Ct)).Action);
    }
}
