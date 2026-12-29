using System.Runtime.CompilerServices;

namespace Airbnb.Admin.Tests;

// The backend's own OpenAPI document is the SPA's contract for it (admin/web/src/api/console.openapi.json, then
// `npm run api:generate` in admin/web). When it changes, this fails and rewrites the file: commit both.
public sealed class ConsoleContractTests
{
    private static string ContractPath([CallerFilePath] string thisFile = "") =>
        Path.GetFullPath(Path.Combine(Path.GetDirectoryName(thisFile)!, "../../web/src/api/console.openapi.json"));

    [Fact]
    public async Task The_committed_console_contract_is_current()
    {
        var ct = TestContext.Current.CancellationToken;
        await using var factory = new ConsoleFactory();
        using var client = factory.CreateClient();

        var current = (await client.GetStringAsync("/openapi/v1.json", ct)).ReplaceLineEndings("\n").TrimEnd() + "\n";
        var path = ContractPath();
        var committed = File.Exists(path) ? (await File.ReadAllTextAsync(path, ct)).ReplaceLineEndings("\n") : "";
        if (committed != current)
        {
            Directory.CreateDirectory(Path.GetDirectoryName(path)!);
            await File.WriteAllTextAsync(path, current, ct);
        }

        Assert.True(committed == current, $"The console contract changed: {path} is rewritten. Run `npm run api:generate` in admin/web and commit both.");
    }
}
