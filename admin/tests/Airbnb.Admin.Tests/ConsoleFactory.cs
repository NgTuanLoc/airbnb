using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;

namespace Airbnb.Admin.Tests;

// The console's backend with test settings and fake upstreams: api, audit and payments, whose /health the Health fake
// answers (by host: api.test, audit.test, payments.test). Each test takes its own, so sign-in limits never carry over.
public sealed class ConsoleFactory(string password = ConsoleFactory.Password) : WebApplicationFactory<Program>
{
    public const string Password = "correct-horse-battery";
    public const string ApiKey = "test-api-key";
    public const string AuditKey = "test-audit-key";
    public const string SiteUrl = "http://site.test";

    public FakeUpstream Api { get; } = new();
    public FakeUpstream Audit { get; } = new();
    public FakeUpstream Health { get; } = new();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseSetting("Admin:Password", password)
            .UseSetting("Admin:ApiKey", ApiKey)
            .UseSetting("Admin:AuditKey", AuditKey)
            .UseSetting("Admin:SiteUrl", SiteUrl);
        string[] services = ["api", "audit", "payments"];
        for (var i = 0; i < services.Length; i++)
        {
            builder.UseSetting($"Admin:Services:{i}", services[i])
                .UseSetting($"Services:{services[i]}:http:0", $"http://{services[i]}.test");
        }
        builder.ConfigureTestServices(services =>
        {
            services.AddHttpClient(Forwarding.ApiClient).ConfigurePrimaryHttpMessageHandler(() => Api);
            services.AddHttpClient(Forwarding.AuditClient).ConfigurePrimaryHttpMessageHandler(() => Audit);
            services.AddHttpClient(ServiceHealth.Client).ConfigurePrimaryHttpMessageHandler(() => Health);
        });
    }

    // A client holding the session cookie.
    public async Task<HttpClient> SignedInClientAsync()
    {
        var client = CreateClient();
        using var response = await client.PostAsJsonAsync("/api/session", new { password = Password }, TestContext.Current.CancellationToken);
        response.EnsureSuccessStatusCode();
        return client;
    }
}
