using System.Net.Http.Json;
using System.Runtime.CompilerServices;
using System.Text.Json;
using Airbnb.Api.Tests.Infrastructure;

namespace Airbnb.Api.Tests;

// The API's OpenAPI document is the contract the frontend's zod schemas are generated from (frontend/lib/api-client/
// openapi.json, then `npm run api:generate` in frontend/).
public sealed class ApiContractTests(InfrastructureFixture infrastructure)
{
    private static string ContractPath([CallerFilePath] string thisFile = "") =>
        Path.GetFullPath(Path.Combine(Path.GetDirectoryName(thisFile)!, "../../../frontend/lib/api-client/openapi.json"));

    [Fact]
    public async Task The_committed_api_contract_is_current()
    {
        await using var factory = new ApiFactory(infrastructure, withMessaging: false);
        using var client = factory.CreateClient();

        await ContractFiles.AssertCurrentAsync(client, "/openapi/v1.json", ContractPath(),
            "Run `npm run api:generate` in frontend/ and commit both.");
    }

    // Every slice calls its request body Command: each needs a schema of its own, or one of them describes them all.
    [Theory]
    [InlineData("/api/bookings", "listingId")]
    [InlineData("/api/reviews", "bookingId")]
    [InlineData("/api/auth/register", "email")]
    public async Task Each_request_body_has_its_own_schema(string path, string property)
    {
        await using var factory = new ApiFactory(infrastructure, withMessaging: false);
        using var client = factory.CreateClient();
        var document = await client.GetFromJsonAsync<JsonElement>("/openapi/v1.json", TestContext.Current.CancellationToken);

        var reference = document.GetProperty("paths").GetProperty(path).GetProperty("post").GetProperty("requestBody")
            .GetProperty("content").GetProperty("application/json").GetProperty("schema").GetProperty("$ref").GetString()!;
        var schema = document.GetProperty("components").GetProperty("schemas").GetProperty(reference.Split('/')[^1]);
        Assert.True(schema.GetProperty("properties").TryGetProperty(property, out _), $"{path} takes {reference}");
    }
}
