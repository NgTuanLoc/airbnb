namespace Airbnb.Api.Tests.Infrastructure;

// An OpenAPI document is a contract another app generates its zod schemas from. When the API's shape changes, the check
// fails and rewrites the committed file: commit it with what the app regenerates from it.
internal static class ContractFiles
{
    public static async Task AssertCurrentAsync(HttpClient client, string documentUrl, string path, string regenerate)
    {
        var ct = TestContext.Current.CancellationToken;
        var current = (await client.GetStringAsync(documentUrl, ct)).ReplaceLineEndings("\n").TrimEnd() + "\n";
        var committed = File.Exists(path) ? (await File.ReadAllTextAsync(path, ct)).ReplaceLineEndings("\n") : "";
        if (committed != current)
        {
            Directory.CreateDirectory(Path.GetDirectoryName(path)!);
            await File.WriteAllTextAsync(path, current, ct);
        }

        Assert.True(committed == current, $"The contract changed: {path} is rewritten. {regenerate}");
    }
}
