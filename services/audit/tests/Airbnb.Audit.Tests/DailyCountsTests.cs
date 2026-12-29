using System.Net;
using System.Net.Http.Json;
using Airbnb.Messaging;

namespace Airbnb.Audit.Tests;

// GET /entries/daily: how many of each action happened on each day in a time zone, for the operator console's activity
// chart. Each test publishes actions of its own and reads only those.
public sealed class DailyCountsTests(ServiceFixture fixture)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private const string Range = "from=2025-03-10T00:00:00Z&to=2025-03-12T00:00:00Z";

    private sealed record DailyCount(DateOnly Date, string Action, int Count);

    private static AuditEvent Event(string action, string subjectId, DateTimeOffset at) =>
        new(Guid.CreateVersion7(), action, ActorId: null, "user", subjectId, at, TraceId: null, new Dictionary<string, string>());

    private async Task<HttpResponseMessage> DailyAsync(string query, string? key = ServiceFixture.ServiceKey)
    {
        using var client = fixture.Service.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Get, $"/entries/daily?{query}");
        if (key is not null)
        {
            request.Headers.Add("X-Service-Key", key);
        }
        return await client.SendAsync(request, Ct);
    }

    private async Task<List<DailyCount>> CountsAsync(string query, params string[] actions)
    {
        using var response = await DailyAsync(query);
        response.EnsureSuccessStatusCode();
        return [.. (await response.Content.ReadFromJsonAsync<List<DailyCount>>(Ct))!.Where(count => actions.Contains(count.Action))];
    }

    [Fact]
    public async Task Counts_are_per_local_day_and_action()
    {
        var subject = $"usr_{Guid.NewGuid():N}";
        var a = $"test.daily-a-{Guid.NewGuid():N}";
        var b = $"test.daily-b-{Guid.NewGuid():N}";
        await fixture.PublishAsync([
            Event(a, subject, new DateTimeOffset(2025, 3, 10, 23, 30, 0, TimeSpan.Zero)), // 08:30 on March 11 in Tokyo
            Event(a, subject, new DateTimeOffset(2025, 3, 11, 1, 0, 0, TimeSpan.Zero)),
            Event(b, subject, new DateTimeOffset(2025, 3, 11, 2, 0, 0, TimeSpan.Zero)),
        ], Ct);
        await fixture.WaitForEntriesAsync(subject, 3, Ct);

        var tokyo = await CountsAsync($"{Range}&timeZone=Asia/Tokyo", a, b);
        var utc = await CountsAsync(Range, a, b);

        Assert.Equal([new(new(2025, 3, 11), a, 2), new(new(2025, 3, 11), b, 1)], tokyo);
        Assert.Equal([new(new(2025, 3, 10), a, 1), new(new(2025, 3, 11), a, 1), new(new(2025, 3, 11), b, 1)], utc);
    }

    [Theory]
    [InlineData("from=2026-01-02T00:00:00Z&to=2026-01-01T00:00:00Z", "from must be before to")]
    [InlineData("from=2025-01-01T00:00:00Z&to=2026-02-06T00:00:00Z", "The range is at most 400 days")]
    [InlineData("from=2026-01-01T00:00:00Z&to=2026-01-02T00:00:00Z&timeZone=Mars/Olympus", "Unknown time zone: Mars/Olympus")]
    public async Task Refused_ranges(string query, string reason)
    {
        using var response = await DailyAsync(query);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(reason, await response.Content.ReadFromJsonAsync<string>(Ct));
    }

    [Fact]
    public async Task Reading_takes_the_service_key()
    {
        using var response = await DailyAsync(Range, key: null);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }
}
