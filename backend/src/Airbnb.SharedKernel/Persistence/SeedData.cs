using System.Reflection;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;

namespace Airbnb.SharedKernel.Persistence;

public static class SeedData
{
    // Inserts a module's seed rows from its Data/Seed/*.json. A table that lacks any of them (a new one, or one an older
    // release filled) gets the whole set afresh, because the files agree with each other: a listing's rating is the average
    // of its seeded reviews. What users added stays, but a review they gave a seed listing drops out of its count.
    // ponytail: an edited seed reaches an existing database only along with a new one. Version the files if that's not enough.
    public static async Task InsertAsync<T>(DbContext db, string fileName, CancellationToken cancellationToken)
        where T : class
    {
        var seeds = Load<T>(typeof(T).Assembly, fileName);
        var ids = seeds.Select(seed => (string)db.Entry(seed).Property("Id").CurrentValue!).ToList();
        var rows = db.Set<T>().Where(row => ids.Contains(EF.Property<string>(row, "Id")));
        if (await rows.CountAsync(cancellationToken) == ids.Count)
        {
            return;
        }

        await rows.ExecuteDeleteAsync(cancellationToken);
        db.AddRange(seeds);
        await db.SaveChangesAsync(cancellationToken);
    }

    // Reads a JSON array embedded in a module's assembly (its Data/Seed/*.json, edited by hand).
    public static IReadOnlyList<T> Load<T>(Assembly assembly, string fileName)
    {
        var resource = assembly.GetManifestResourceNames().SingleOrDefault(name => name.EndsWith($".Seed.{fileName}", StringComparison.Ordinal))
            ?? throw new InvalidOperationException($"Seed file '{fileName}' is not embedded in {assembly.GetName().Name}.");

        using var stream = assembly.GetManifestResourceStream(resource)!;
        return JsonSerializer.Deserialize<List<T>>(stream, JsonSerializerOptions.Web)
            ?? throw new InvalidOperationException($"Seed file '{fileName}' is empty.");
    }
}
