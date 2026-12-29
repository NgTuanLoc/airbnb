using System.Runtime.CompilerServices;
using Airbnb.Api.Tests.Infrastructure;

namespace Airbnb.Api.Tests.Admin;

// The admin document is the operator console's contract: admin/web generates its zod schemas from it.
public sealed class AdminContractTests(InfrastructureFixture infrastructure)
{
    private static string ContractPath([CallerFilePath] string thisFile = "") =>
        Path.GetFullPath(Path.Combine(Path.GetDirectoryName(thisFile)!, "../../../../admin/web/src/api/api.openapi.json"));

    [Fact]
    public async Task The_committed_admin_contract_is_current()
    {
        await using var factory = new ApiFactory(infrastructure, withMessaging: false);
        using var client = factory.CreateClient();

        await ContractFiles.AssertCurrentAsync(client, "/openapi/admin.json", ContractPath(),
            "Run `npm run api:generate` in admin/web and commit both.");
    }
}
