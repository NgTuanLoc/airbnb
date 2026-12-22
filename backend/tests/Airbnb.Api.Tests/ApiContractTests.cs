using System.Runtime.CompilerServices;
using Airbnb.Api.Tests.Infrastructure;

namespace Airbnb.Api.Tests;

// The API's OpenAPI document is the contract the frontend's zod schemas are generated from (frontend/lib/api-client/
// openapi.json, then `npm run api:generate` in frontend/). When the API's shape changes, this fails and rewrites the
// file: commit it with the regenerated schemas.
public sealed class ApiContractTests(InfrastructureFixture infrastructure)
{
    private static string ContractPath([CallerFilePath] string thisFile = "") =>
        Path.GetFullPath(Path.Combine(Path.GetDirectoryName(thisFile)!, "../../../frontend/lib/api-client/openapi.json"));

    [Fact]
    public async Task The_committed_api_contract_is_current()
    {
        var ct = TestContext.Current.CancellationToken;
        await using var factory = new ApiFactory(infrastructure, withMessaging: false);
        using var client = factory.CreateClient();

        var current = (await client.GetStringAsync("/openapi/v1.json", ct)).ReplaceLineEndings("\n").TrimEnd() + "\n";
        var path = ContractPath();
        var committed = File.Exists(path) ? (await File.ReadAllTextAsync(path, ct)).ReplaceLineEndings("\n") : "";
        if (committed != current)
        {
            await File.WriteAllTextAsync(path, current, ct);
        }

        Assert.True(committed == current, $"The API contract changed: {path} is rewritten. Run `npm run api:generate` in frontend/ and commit both.");
    }
}
