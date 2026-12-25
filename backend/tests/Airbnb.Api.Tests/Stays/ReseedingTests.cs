using Airbnb.Api.Tests.Infrastructure;
using Airbnb.Modules.Stays;
using Airbnb.SharedKernel;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Npgsql;

namespace Airbnb.Api.Tests.Stays;

// How a database that already has seeds takes a new release's (SeedData.InsertAsync). On databases of its own: the
// shared one's seeds are what every other test reads.
public sealed class ReseedingTests(InfrastructureFixture infrastructure)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    [Fact]
    public async Task A_database_with_older_seeds_gets_the_current_ones_and_keeps_its_hosts_listings()
    {
        await using var database = await CreateAsync();
        await MigrateAsync(database);
        await ExecuteAsync(database, """
            UPDATE stays.listings SET "Id" = 'hl-1', "Title" = 'A host''s own' WHERE "Id" = 'l2';
            DELETE FROM stays.listings WHERE "Id" = 'l3';
            UPDATE stays.listings SET "Title" = 'As it was once' WHERE "Id" = 'l1';
            """);

        await MigrateAsync(database);

        Assert.Equal("Cozy cabin in the pines", await ScalarAsync(database, """SELECT "Title" FROM stays.listings WHERE "Id" = 'l1'"""));
        Assert.Equal("A host's own", await ScalarAsync(database, """SELECT "Title" FROM stays.listings WHERE "Id" = 'hl-1'"""));
        Assert.Equal(2L, await ScalarAsync(database, """SELECT count(*) FROM stays.listings WHERE "Id" IN ('l2', 'l3')"""));
    }

    [Fact]
    public async Task A_restart_leaves_a_complete_set_alone()
    {
        await using var database = await CreateAsync();
        await MigrateAsync(database);
        // A guest's review counted since: starting over would lose it.
        await ExecuteAsync(database, """UPDATE stays.listings SET "ReviewCount" = 1000 WHERE "Id" = 'l1'""");

        await MigrateAsync(database);

        Assert.Equal(1000, await ScalarAsync(database, """SELECT "ReviewCount" FROM stays.listings WHERE "Id" = 'l1'"""));
    }

    private async Task<NpgsqlDataSource> CreateAsync()
    {
        var name = $"reseeding_{Guid.NewGuid():N}";
        await using var server = NpgsqlDataSource.Create(infrastructure.PostgresConnectionString);
        await ExecuteAsync(server, $"""CREATE DATABASE "{name}" """);
        return NpgsqlDataSource.Create(new NpgsqlConnectionStringBuilder(infrastructure.PostgresConnectionString) { Database = name });
    }

    private static async Task MigrateAsync(NpgsqlDataSource database)
    {
        var builder = Host.CreateApplicationBuilder();
        builder.Services.AddSingleton(database);
        builder.AddStaysModuleDatabase();
        using var host = builder.Build();
        await host.Services.GetRequiredService<IModuleMigrator>().MigrateAsync(Ct);
    }

    private static async Task ExecuteAsync(NpgsqlDataSource database, string sql)
    {
        await using var command = database.CreateCommand(sql);
        await command.ExecuteNonQueryAsync(Ct);
    }

    private static async Task<object?> ScalarAsync(NpgsqlDataSource database, string sql)
    {
        await using var command = database.CreateCommand(sql);
        return await command.ExecuteScalarAsync(Ct);
    }
}
