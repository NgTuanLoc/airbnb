using Airbnb.Api.Tests.Infrastructure;
using Airbnb.Modules.Reviews;
using Airbnb.Modules.Reviews.Data;
using Airbnb.SharedKernel;
using Airbnb.SharedKernel.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Npgsql;

namespace Airbnb.Api.Tests.Reviews;

// A database an older release seeded keeps its reviews (SeedData.InsertAsync leaves a complete set alone), so the
// migration that brought category ratings fills them in from the seed file. On a database of its own, like ReseedingTests.
public sealed class ReviewsMigrationTests(InfrastructureFixture infrastructure)
{
    // The migration before the categories.
    private const string Older = "20261213060021_Outbox";

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Seeded_stay_reviews_get_their_category_ratings_from_the_seed_file()
    {
        await using var database = await CreateAsync();
        using var host = Build(database);
        await MigrateAsync(host);
        await MigrateAsync(host, Older); // drops the category columns: the database as the older release left it

        await MigrateAsync(host);

        var expected = SeedData.Load<Categories>(typeof(ReviewsModule).Assembly, "reviews.json").Where(seed => seed.Cleanliness is not null);
        Assert.NotEmpty(expected);
        Assert.Equal(expected.OrderBy(row => row.Id, StringComparer.Ordinal), (await RatedAsync(database)).OrderBy(row => row.Id, StringComparer.Ordinal));
    }

    private sealed record Categories(string Id, int? Cleanliness, int? Accuracy, int? CheckIn, int? Communication, int? Location, int? Value);

    private async Task<NpgsqlDataSource> CreateAsync()
    {
        var name = $"reviews_migration_{Guid.NewGuid():N}";
        await using var server = NpgsqlDataSource.Create(infrastructure.PostgresConnectionString);
        await using (var command = server.CreateCommand($"""CREATE DATABASE "{name}" """))
        {
            await command.ExecuteNonQueryAsync(Ct);
        }

        return NpgsqlDataSource.Create(new NpgsqlConnectionStringBuilder(infrastructure.PostgresConnectionString) { Database = name });
    }

    private static IHost Build(NpgsqlDataSource database)
    {
        var builder = Host.CreateApplicationBuilder();
        builder.Services.AddSingleton(database);
        builder.AddReviewsModuleDatabase();
        return builder.Build();
    }

    // To the latest migration (and the seeds) the way the MigrationService does, or back to an older one.
    private static async Task MigrateAsync(IHost host, string? target = null)
    {
        if (target is null)
        {
            await host.Services.GetRequiredService<IModuleMigrator>().MigrateAsync(Ct);
            return;
        }

        await using var scope = host.Services.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<ReviewsDbContext>().GetService<IMigrator>().MigrateAsync(target, cancellationToken: Ct);
    }

    private static async Task<List<Categories>> RatedAsync(NpgsqlDataSource database)
    {
        await using var command = database.CreateCommand("""
            SELECT "Id", "Cleanliness", "Accuracy", "CheckIn", "Communication", "Location", "Value"
            FROM reviews.reviews WHERE "Cleanliness" IS NOT NULL
            """);
        await using var reader = await command.ExecuteReaderAsync(Ct);
        var rows = new List<Categories>();
        while (await reader.ReadAsync(Ct))
        {
            rows.Add(new Categories(reader.GetString(0), reader.GetInt32(1), reader.GetInt32(2), reader.GetInt32(3), reader.GetInt32(4), reader.GetInt32(5), reader.GetInt32(6)));
        }

        return rows;
    }
}
