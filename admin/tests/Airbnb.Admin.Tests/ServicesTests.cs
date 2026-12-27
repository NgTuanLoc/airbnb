using System.Diagnostics;
using System.Net;
using System.Net.Http.Json;

namespace Airbnb.Admin.Tests;

// GET /api/services: each service's /health, at once, 2 s each and no retries.
public sealed class ServicesTests
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private sealed record ServiceStatus(string Name, string Status, int LatencyMs);

    [Fact]
    public async Task Services_are_healthy_unhealthy_or_down()
    {
        await using var factory = new ConsoleFactory();
        factory.Health.Respond = async (request, ct) =>
        {
            switch (request.RequestUri!.Host)
            {
                case "api.test":
                    return new HttpResponseMessage(HttpStatusCode.OK);
                case "audit.test":
                    return new HttpResponseMessage(HttpStatusCode.ServiceUnavailable);
                default:
                    await Task.Delay(Timeout.InfiniteTimeSpan, ct);
                    throw new UnreachableException();
            }
        };
        using var client = await factory.SignedInClientAsync();

        var watch = Stopwatch.StartNew();
        var services = await client.GetFromJsonAsync<List<ServiceStatus>>("/api/services", Ct);
        watch.Stop();

        Assert.Equal([("api", "healthy"), ("audit", "unhealthy"), ("payments", "down")], services!.Select(s => (s.Name, s.Status)));
        Assert.Equal(["/health"], factory.Health.Requests.Where(r => r.Uri.Host == "payments.test").Select(r => r.Uri.AbsolutePath));
        Assert.InRange(watch.Elapsed, TimeSpan.Zero, TimeSpan.FromSeconds(4));
    }

    [Fact]
    public async Task Services_need_a_session()
    {
        await using var factory = new ConsoleFactory();
        using var client = factory.CreateClient();

        using var response = await client.GetAsync("/api/services", Ct);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Empty(factory.Health.Requests);
    }
}
