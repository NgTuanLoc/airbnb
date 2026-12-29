using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Airbnb.Admin.Tests;

// POST/GET/DELETE /api/session: one password for an HttpOnly cookie.
public sealed class SessionTests
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private static readonly WebApplicationFactoryClientOptions WithoutCookies = new() { HandleCookies = false };

    private static Task<HttpResponseMessage> SignInAsync(HttpClient client, string password) =>
        client.PostAsJsonAsync("/api/session", new { password }, Ct);

    [Fact]
    public async Task Signing_in_sets_an_http_only_strict_cookie()
    {
        await using var factory = new ConsoleFactory();
        using var client = factory.CreateClient(WithoutCookies);

        using var response = await SignInAsync(client, ConsoleFactory.Password);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        var cookie = Assert.Single(response.Headers.GetValues("Set-Cookie"));
        Assert.StartsWith("admin_session=", cookie);
        Assert.Contains("httponly", cookie, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("samesite=strict", cookie, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task A_wrong_password_is_401_without_a_cookie()
    {
        await using var factory = new ConsoleFactory();
        using var client = factory.CreateClient(WithoutCookies);

        using var response = await SignInAsync(client, "wrong-horse");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.False(response.Headers.Contains("Set-Cookie"));
        var problem = await response.Content.ReadFromJsonAsync<JsonElement>(Ct);
        Assert.Equal("That password isn't right.", problem.GetProperty("title").GetString());
    }

    [Fact]
    public async Task The_session_names_the_site_once_signed_in()
    {
        await using var factory = new ConsoleFactory();
        using var client = factory.CreateClient();

        using var before = await client.GetAsync("/api/session", Ct);
        using (var signIn = await SignInAsync(client, ConsoleFactory.Password))
        {
            Assert.Equal(HttpStatusCode.NoContent, signIn.StatusCode);
        }
        var after = await client.GetFromJsonAsync<JsonElement>("/api/session", Ct);

        Assert.Equal(HttpStatusCode.Unauthorized, before.StatusCode);
        Assert.Equal(ConsoleFactory.SiteUrl, after.GetProperty("siteUrl").GetString());
    }

    [Fact]
    public async Task Signing_out_ends_the_session()
    {
        await using var factory = new ConsoleFactory();
        using var client = await factory.SignedInClientAsync();

        using var signOut = await client.DeleteAsync("/api/session", Ct);
        using var session = await client.GetAsync("/api/session", Ct);

        Assert.Equal(HttpStatusCode.NoContent, signOut.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, session.StatusCode);
    }

    [Fact]
    public async Task The_eleventh_try_in_a_minute_is_429()
    {
        await using var factory = new ConsoleFactory();
        using var client = factory.CreateClient();

        for (var i = 0; i < Session.TriesPerMinute; i++)
        {
            using var wrong = await SignInAsync(client, "wrong-horse");
            Assert.Equal(HttpStatusCode.Unauthorized, wrong.StatusCode);
        }
        using var eleventh = await SignInAsync(client, ConsoleFactory.Password);

        Assert.Equal(HttpStatusCode.TooManyRequests, eleventh.StatusCode);
    }

    [Fact]
    public void Without_a_password_the_console_does_not_start()
    {
        using var factory = new ConsoleFactory(password: "");

        var error = Assert.Throws<InvalidOperationException>(() => factory.CreateClient());

        Assert.Contains("Admin:Password", error.Message);
    }
}
