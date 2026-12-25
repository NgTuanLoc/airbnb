using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Airbnb.Api.Tests.Infrastructure;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;

namespace Airbnb.Api.Tests.Identity;

// Login & security's "Recent activity": the signed-in person's own account events, read from the audit service.
public sealed class ActivityTests(InfrastructureFixture infrastructure)
{
    private const string ServiceKey = "test-audit-key";

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    // The audit service: answers with `status` and `body`, remembering what it was asked.
    private sealed class FakeAuditService(HttpStatusCode status, string body) : HttpMessageHandler
    {
        public string? PathAndQuery { get; private set; }

        public string? Key { get; private set; }

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            PathAndQuery = request.RequestUri!.PathAndQuery;
            Key = request.Headers.TryGetValues("X-Service-Key", out var keys) ? keys.Single() : null;
            return Task.FromResult(new HttpResponseMessage(status) { Content = new StringContent(body, Encoding.UTF8, "application/json") });
        }
    }

    private WebApplicationFactory<Program> Factory(FakeAuditService audit) =>
        new ApiFactory(infrastructure).WithWebHostBuilder(builder => builder
            .UseSetting("Audit:ServiceKey", ServiceKey)
            .ConfigureTestServices(services => services.AddHttpClient("audit").ConfigurePrimaryHttpMessageHandler(() => audit)));

    private static async Task<(HttpStatusCode Status, JsonElement Body)> ActivityAsync(HttpClient client, string? token)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/auth/activity");
        if (token is not null)
        {
            request.Authorized(token);
        }
        using var response = await client.SendAsync(request, Ct);
        var text = await response.Content.ReadAsStringAsync(Ct);
        return (response.StatusCode, text.Length == 0 ? default : JsonElement.Parse(text));
    }

    [Fact]
    public async Task Activity_lists_the_signed_in_persons_own_account_events_newest_first()
    {
        var audit = new FakeAuditService(HttpStatusCode.OK, """
            [
              {"id":"0194f3a0-0000-7000-8000-000000000002","action":"account.signed-in","actorId":"u","subjectType":"user","subjectId":"u",
               "occurredAt":"2026-12-25T10:05:00+00:00","recordedAt":"2026-12-25T10:05:01+00:00","traceId":null,
               "details":{"method":"google","ip":"203.0.113.7"}},
              {"id":"0194f3a0-0000-7000-8000-000000000001","action":"account.signed-out","actorId":"u","subjectType":"user","subjectId":"u",
               "occurredAt":"2026-12-25T10:00:00+00:00","recordedAt":"2026-12-25T10:00:01+00:00","traceId":null,"details":{}}
            ]
            """);
        await using var factory = Factory(audit);
        using var client = factory.CreateClient();
        var (token, userId, _) = await AuthHelpers.RegisterAsync(client);

        var (status, body) = await ActivityAsync(client, token);

        Assert.Equal(HttpStatusCode.OK, status);
        Assert.Equal(
            """{"entries":[{"action":"account.signed-in","occurredAt":"2026-12-25T10:05:00+00:00","method":"google","ip":"203.0.113.7"},{"action":"account.signed-out","occurredAt":"2026-12-25T10:00:00+00:00"}]}""",
            body.GetProperty("data").GetRawText());
        Assert.Equal($"/entries?subjectType=user&subjectId={userId}&limit=20", audit.PathAndQuery);
        Assert.Equal(ServiceKey, audit.Key);
    }

    [Fact]
    public async Task Activity_is_unavailable_when_the_audit_service_refuses()
    {
        await using var factory = Factory(new FakeAuditService(HttpStatusCode.Unauthorized, ""));
        using var client = factory.CreateClient();
        var (token, _, _) = await AuthHelpers.RegisterAsync(client);

        var (status, body) = await ActivityAsync(client, token);

        Assert.Equal(HttpStatusCode.ServiceUnavailable, status);
        Assert.Equal("Recent activity isn't available right now", body.GetProperty("error").GetString());
    }

    [Fact]
    public async Task Activity_needs_a_session()
    {
        await using var factory = Factory(new FakeAuditService(HttpStatusCode.OK, "[]"));
        using var client = factory.CreateClient();

        var (status, _) = await ActivityAsync(client, token: null);

        Assert.Equal(HttpStatusCode.Unauthorized, status);
    }

    [Fact]
    public async Task Without_an_audit_service_key_there_is_no_activity_endpoint()
    {
        await using var factory = new ApiFactory(infrastructure);
        using var client = factory.CreateClient();
        var (token, _, _) = await AuthHelpers.RegisterAsync(client);

        var (status, _) = await ActivityAsync(client, token);

        Assert.Equal(HttpStatusCode.NotFound, status);
    }
}
