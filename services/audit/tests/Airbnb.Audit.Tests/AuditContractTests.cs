using System.Runtime.CompilerServices;

namespace Airbnb.Audit.Tests;

// The service's OpenAPI document is the operator console's contract for the trail (admin/web/src/api/audit.openapi.json,
// then `npm run api:generate` in admin/web). When it changes, this fails and rewrites the file: commit both.
public sealed class AuditContractTests(ServiceFixture fixture)
{
    private static string ContractPath([CallerFilePath] string thisFile = "") =>
        Path.GetFullPath(Path.Combine(Path.GetDirectoryName(thisFile)!, "../../../../admin/web/src/api/audit.openapi.json"));

    [Fact]
    public async Task The_committed_audit_contract_is_current()
    {
        var ct = TestContext.Current.CancellationToken;
        using var client = fixture.Service.CreateClient();

        var current = (await client.GetStringAsync("/openapi/v1.json", ct)).ReplaceLineEndings("\n").TrimEnd() + "\n";
        var path = ContractPath();
        var committed = File.Exists(path) ? (await File.ReadAllTextAsync(path, ct)).ReplaceLineEndings("\n") : "";
        if (committed != current)
        {
            await File.WriteAllTextAsync(path, current, ct);
        }

        Assert.True(committed == current, $"The audit contract changed: {path} is rewritten. Run `npm run api:generate` in admin/web and commit both.");
    }
}
