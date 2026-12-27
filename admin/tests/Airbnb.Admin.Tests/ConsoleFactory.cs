using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Airbnb.Admin.Tests;

// The console's backend with test settings. Each test takes its own, so sign-in limits never carry over.
public sealed class ConsoleFactory(string password = ConsoleFactory.Password) : WebApplicationFactory<Program>
{
    public const string Password = "correct-horse-battery";
    public const string ApiKey = "test-api-key";
    public const string AuditKey = "test-audit-key";
    public const string SiteUrl = "http://site.test";

    protected override void ConfigureWebHost(IWebHostBuilder builder) =>
        builder.UseSetting("Admin:Password", password)
            .UseSetting("Admin:ApiKey", ApiKey)
            .UseSetting("Admin:AuditKey", AuditKey)
            .UseSetting("Admin:SiteUrl", SiteUrl);

    // A client holding the session cookie.
    public async Task<HttpClient> SignedInClientAsync()
    {
        var client = CreateClient();
        using var response = await client.PostAsJsonAsync("/api/session", new { password = Password }, TestContext.Current.CancellationToken);
        response.EnsureSuccessStatusCode();
        return client;
    }
}
