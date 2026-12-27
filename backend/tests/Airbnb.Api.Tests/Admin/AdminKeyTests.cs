using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Airbnb.Api.Tests.Infrastructure;

namespace Airbnb.Api.Tests.Admin;

// The console's reads take the admin key, and stay out of the site's OpenAPI document.
public sealed class AdminKeyTests(InfrastructureFixture infrastructure)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Without_a_configured_key_the_admin_endpoints_are_not_found()
    {
        await using var factory = new ApiFactory(infrastructure, withMessaging: false);
        using var client = factory.CreateClient();

        using var response = await AdminRequests.GetAsync(client, "/api/admin/listings", "any-key");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Equal(Envelope.Error(response, "Not Found"), await response.Content.ReadAsStringAsync(Ct));
    }

    [Fact]
    public async Task A_wrong_or_missing_key_is_401()
    {
        await using var factory = new ApiFactory(infrastructure, withMessaging: false).WithAdminKey();
        using var client = factory.CreateClient();

        using var wrong = await AdminRequests.GetAsync(client, "/api/admin/listings", "nope");
        using var missing = await AdminRequests.GetAsync(client, "/api/admin/listings", key: null);

        Assert.Equal(HttpStatusCode.Unauthorized, wrong.StatusCode);
        Assert.Equal(Envelope.Error(wrong, "Send the admin key"), await wrong.Content.ReadAsStringAsync(Ct));
        Assert.Equal(HttpStatusCode.Unauthorized, missing.StatusCode);
    }

    [Fact]
    public async Task The_right_key_reads()
    {
        await using var factory = new ApiFactory(infrastructure, withMessaging: false).WithAdminKey();
        using var client = factory.CreateClient();

        var (data, meta) = await AdminRequests.PageAsync(client, "/api/admin/listings");

        Assert.Equal(JsonValueKind.Array, data.ValueKind);
        Assert.Equal(50, meta.GetProperty("limit").GetInt32());
    }

    [Fact]
    public async Task The_site_document_has_no_admin_paths()
    {
        await using var factory = new ApiFactory(infrastructure, withMessaging: false);
        using var client = factory.CreateClient();

        var site = await client.GetFromJsonAsync<JsonElement>("/openapi/v1.json", Ct);
        var admin = await client.GetFromJsonAsync<JsonElement>("/openapi/admin.json", Ct);

        Assert.DoesNotContain(site.GetProperty("paths").EnumerateObject(), path => path.Name.StartsWith("/api/admin", StringComparison.Ordinal));
        var adminPaths = admin.GetProperty("paths").EnumerateObject().Select(path => path.Name).ToList();
        Assert.NotEmpty(adminPaths);
        Assert.All(adminPaths, path => Assert.StartsWith("/api/admin/", path, StringComparison.Ordinal));
    }
}
