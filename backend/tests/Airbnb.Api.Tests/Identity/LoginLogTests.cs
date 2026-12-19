using System.Net;
using System.Net.Http.Json;
using Airbnb.Api.Tests.Infrastructure;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Logging;

namespace Airbnb.Api.Tests.Identity;

// Refused log-ins leave a trace for whoever watches for attacks, without the email or the password in it.
public sealed class LoginLogTests(InfrastructureFixture infrastructure)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Failed_and_blocked_logins_are_logged_without_the_credentials()
    {
        using var logs = new LogCapture();
        await using var factory = new ApiFactory(infrastructure, withMessaging: false).WithWebHostBuilder(builder => builder
            .UseSetting("RateLimiting:WritesPerMinute", "1000")
            .ConfigureLogging(logging => logging.AddProvider(logs)));
        using var client = factory.CreateClient();
        var email = $"watched-{Guid.NewGuid():N}@example.com";

        HttpStatusCode last = default;
        for (var attempt = 0; attempt < 11; attempt++)
        {
            using var response = await client.PostAsJsonAsync("/api/auth/login", new { email, password = "not-the-password" }, Ct);
            last = response.StatusCode;
        }

        Assert.Equal(HttpStatusCode.TooManyRequests, last);
        Assert.Equal(10, logs.Entries.Count(e => e.Level == LogLevel.Information && e.Message.StartsWith("A log-in failed", StringComparison.Ordinal)));
        Assert.Single(logs.Entries, e => e.Level == LogLevel.Warning && e.Message.StartsWith("A log-in was blocked", StringComparison.Ordinal));
        Assert.DoesNotContain(logs.Entries, e => e.Message.Contains(email, StringComparison.OrdinalIgnoreCase) || e.Message.Contains("not-the-password", StringComparison.Ordinal));
    }
}
