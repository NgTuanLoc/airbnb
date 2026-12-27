using System.Runtime.CompilerServices;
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
}
