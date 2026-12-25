using System.Net;
using System.Net.Http.Json;
using Airbnb.Api.Tests.Infrastructure;

namespace Airbnb.Api.Tests.Identity;

// What Identity records for the audit trail (docs/superpowers/specs/2026-12-25-audit-trail-design.md): who registered
// and signed in and out, how, and from where. Each listener binds before the test acts, so it sees all of a user's events.
public sealed class AccountAuditTests(InfrastructureFixture infrastructure)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Registering_records_the_account_and_its_first_sign_in()
    {
        await using var factory = new ApiFactory(infrastructure);
        using var client = factory.CreateClient();
        await using var audit = await AuditListener.StartAsync(infrastructure);

        var (_, userId, _) = await AuthHelpers.RegisterAsync(client);

        var events = await audit.ForAsync(userId, 2);
        Assert.Equal(["account.registered method=password", "account.signed-in method=password"], AuditListener.Describe(events));
        Assert.All(events, e => Assert.Equal((userId, "user", userId), (e.ActorId, e.SubjectType, e.SubjectId)));
    }

    [Fact]
    public async Task A_sign_in_records_the_clients_address()
    {
        await using var factory = new ApiFactory(infrastructure);
        using var client = factory.CreateClient();
        await using var audit = await AuditListener.StartAsync(infrastructure);
        var (_, userId, email) = await AuthHelpers.RegisterAsync(client);

        // An IPv4 browser as a dual-stack socket reports it: recorded as the IPv4 address people know.
        Assert.Equal(HttpStatusCode.OK, await LogInAsync(client, email, forwardedFor: "::ffff:203.0.113.7"));

        Assert.Equal("account.signed-in ip=203.0.113.7 method=password", AuditListener.Describe(await audit.ForAsync(userId, 3))[^1]);
    }

    [Fact]
    public async Task Signing_out_records_it_once()
    {
        await using var factory = new ApiFactory(infrastructure);
        using var client = factory.CreateClient();
        await using var audit = await AuditListener.StartAsync(infrastructure);
        var (token, userId, email) = await AuthHelpers.RegisterAsync(client);

        await LogOutAsync(client, token);
        await LogOutAsync(client, token);
        // Anything the second logout recorded would arrive before this sign-in's event.
        Assert.Equal(HttpStatusCode.OK, await LogInAsync(client, email));

        Assert.Equal(["account.registered", "account.signed-in", "account.signed-out", "account.signed-in"],
            (await audit.ForAsync(userId, 4)).Select(e => e.Action));
    }

    private static async Task LogOutAsync(HttpClient client, string token)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/auth/logout").Authorized(token);
        using var response = await client.SendAsync(request, Ct);
        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
    }

    // POST /api/auth/login as the Next.js server sends it: the browser's address in X-Forwarded-For (test connections have
    // none of their own, so the API takes the forwarded one).
    private static async Task<HttpStatusCode> LogInAsync(HttpClient client, string email, string forwardedFor = "198.51.100.1")
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/auth/login") { Content = JsonContent.Create(new { email, password = "correct-horse" }) };
        request.Headers.Add("X-Forwarded-For", forwardedFor);
        using var response = await client.SendAsync(request, Ct);
        return response.StatusCode;
    }
}
