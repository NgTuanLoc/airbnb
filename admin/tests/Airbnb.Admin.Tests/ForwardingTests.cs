using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc.Testing;
using static Airbnb.Admin.Tests.FakeUpstream;

namespace Airbnb.Admin.Tests;

// GET /api/admin/{**path} and /api/audit/entries[/daily]: the SPA's reads, passed on with the upstream's key.
public sealed class ForwardingTests
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Forwarding_adds_the_admin_key_and_the_query()
    {
        await using var factory = new ConsoleFactory();
        const string refusal = """{"success":false,"error":"Limit: The field Limit must be between 1 and 100."}""";
        factory.Api.Respond = (_, _) => Task.FromResult(Json(HttpStatusCode.BadRequest, refusal));
        using var client = await factory.SignedInClientAsync();

        using var response = await client.GetAsync("/api/admin/listings?search=loft&page=2", Ct);

        var sent = Assert.Single(factory.Api.Requests);
        Assert.Equal(HttpMethod.Get, sent.Method);
        Assert.Equal("/api/admin/listings?search=loft&page=2", sent.Uri.PathAndQuery);
        Assert.Equal([ConsoleFactory.ApiKey], sent.Headers.GetValues("X-Admin-Key"));
        Assert.False(sent.Headers.Contains("Cookie"));
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("application/json; charset=utf-8", response.Content.Headers.ContentType?.ToString());
        Assert.Equal(refusal, await response.Content.ReadAsStringAsync(Ct));
    }

    [Fact]
    public async Task Audit_reads_go_to_the_audit_service_with_its_key()
    {
        await using var factory = new ConsoleFactory();
        using var client = await factory.SignedInClientAsync();

        using var entries = await client.GetAsync("/api/audit/entries?limit=5", Ct);
        using var daily = await client.GetAsync("/api/audit/entries/daily?from=2026-01-01T00:00:00Z&to=2026-01-08T00:00:00Z", Ct);

        Assert.Equal((HttpStatusCode.OK, HttpStatusCode.OK), (entries.StatusCode, daily.StatusCode));
        Assert.Equal(["/entries?limit=5", "/entries/daily?from=2026-01-01T00:00:00Z&to=2026-01-08T00:00:00Z"],
            factory.Audit.Requests.Select(request => request.Uri.PathAndQuery));
        Assert.All(factory.Audit.Requests, request => Assert.Equal([ConsoleFactory.AuditKey], request.Headers.GetValues("X-Service-Key")));
        Assert.Empty(factory.Api.Requests);
    }

    [Fact]
    public async Task Forwarding_needs_a_session()
    {
        await using var factory = new ConsoleFactory();
        using var client = factory.CreateClient();

        using var admin = await client.GetAsync("/api/admin/listings", Ct);
        using var audit = await client.GetAsync("/api/audit/entries", Ct);

        Assert.Equal((HttpStatusCode.Unauthorized, HttpStatusCode.Unauthorized), (admin.StatusCode, audit.StatusCode));
        Assert.Empty(factory.Api.Requests);
        Assert.Empty(factory.Audit.Requests);
    }

    // Raw paths, as a proxy in front might pass them on (an HttpClient resolves the dots before sending).
    [Theory]
    [InlineData("/api/admin/../accounts")]
    [InlineData("/api/admin/listings/%2e%2e/%2E%2E/health")]
    public async Task A_path_that_climbs_out_is_refused(string path)
    {
        await using var factory = new ConsoleFactory();
        var cookie = await SessionCookieAsync(factory);

        var context = await factory.Server.SendAsync(request =>
        {
            request.Request.Method = HttpMethods.Get;
            request.Request.Path = new PathString(path);
            request.Request.Headers.Cookie = cookie;
        }, Ct);

        Assert.Equal(StatusCodes.Status400BadRequest, context.Response.StatusCode);
        Assert.Empty(factory.Api.Requests);
    }

    private static async Task<string> SessionCookieAsync(ConsoleFactory factory)
    {
        using var client = factory.CreateClient(new WebApplicationFactoryClientOptions { HandleCookies = false });
        using var response = await client.PostAsJsonAsync("/api/session", new { password = ConsoleFactory.Password }, Ct);
        return response.Headers.GetValues("Set-Cookie").Single().Split(';')[0];
    }

    [Fact]
    public async Task Other_methods_are_refused()
    {
        await using var factory = new ConsoleFactory();
        using var client = await factory.SignedInClientAsync();

        using var response = await client.PostAsync("/api/admin/listings", content: null, Ct);

        Assert.Equal(HttpStatusCode.MethodNotAllowed, response.StatusCode);
        Assert.Empty(factory.Api.Requests);
    }

    [Fact]
    public async Task An_upstream_401_or_no_answer_is_502()
    {
        await using var factory = new ConsoleFactory();
        using var client = await factory.SignedInClientAsync();

        factory.Api.Respond = (_, _) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.Unauthorized));
        using var refusedKey = await client.GetAsync("/api/admin/listings", Ct);
        factory.Api.Respond = (_, _) => Task.FromException<HttpResponseMessage>(new HttpRequestException("Connection refused"));
        using var noAnswer = await client.GetAsync("/api/admin/listings", Ct);

        Assert.Equal((HttpStatusCode.BadGateway, HttpStatusCode.BadGateway), (refusedKey.StatusCode, noAnswer.StatusCode));
        Assert.Equal(2, factory.Api.Requests.Count);
    }

    [Theory]
    [InlineData("listings", true)]
    [InlineData("bookings/bk_1", true)]
    [InlineData("../x", false)]
    [InlineData("a/../b", false)]
    [InlineData("..", false)]
    [InlineData("a/./b", false)]
    [InlineData("%2e%2e/x", false)]
    [InlineData(@"a\..\b", false)]
    [InlineData("..%2Fx", false)]
    [InlineData("a%5C..%5Cb", false)]
    public void Only_paths_that_stay_put_are_safe(string path, bool safe) => Assert.Equal(safe, Forwarding.IsSafe(path));
}
