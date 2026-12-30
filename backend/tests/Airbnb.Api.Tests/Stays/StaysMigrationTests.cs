using System.Text.Json;
using Airbnb.Api.Tests.Infrastructure;
using Airbnb.Modules.Stays;
using Airbnb.Modules.Stays.Data;
using Airbnb.SharedKernel;
using Airbnb.SharedKernel.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Npgsql;

namespace Airbnb.Api.Tests.Stays;

// A database an older release seeded keeps its listings (SeedData.InsertAsync leaves a complete set alone), so the
// migration that brought the stay's details fills them in from the seed file, amenities included. On a database of its
// own, like ReseedingTests.
public sealed class StaysMigrationTests(InfrastructureFixture infrastructure)
{
    // The migration before the details.
    private const string Older = "20261225051339_Outbox";

    // The migration before photo rooms.
    private const string BeforeRooms = "20261230024539_ListingDetails";

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Seeded_listings_get_their_details_from_the_seed_file()
    {
        await using var database = await CreateAsync();
        using var host = Build(database);
        await MigrateAsync(host);
        await MigrateAsync(host, Older); // drops the detail columns: the database as the older release left it
        await ExecuteAsync(database, """UPDATE stays.listings SET "Amenities" = ARRAY['Wifi']""");

        await MigrateAsync(host);

        var expected = SeedData.Load<Details>(typeof(StaysModule).Assembly, "listings.json").Select(Json).Order(StringComparer.Ordinal);
        Assert.Equal(expected, (await SeededAsync(database)).Select(Json).Order(StringComparer.Ordinal));
    }

    [Fact]
    public async Task Seeded_photos_get_their_rooms_and_a_host_listings_photos_none()
    {
        await using var database = await CreateAsync();
        using var host = Build(database);
        await MigrateAsync(host);
        await MigrateAsync(host, BeforeRooms); // drops the rooms: the database as the older release left it
        // A host listing saved back then: l1's row under a host listing's id.
        await ExecuteAsync(database, """
            CREATE TEMP TABLE older_listing AS SELECT * FROM stays.listings WHERE "Id" = 'l1';
            UPDATE older_listing SET "Id" = 'hl-older';
            INSERT INTO stays.listings SELECT * FROM older_listing;
            """);

        await MigrateAsync(host);

        var rooms = await RoomsAsync(database);
        Assert.All(
            SeedData.Load<Rooms>(typeof(StaysModule).Assembly, "listings.json"),
            seed => Assert.Equal(seed.PhotoRooms, rooms[seed.Id]));
        Assert.Equal(["", "", "", "", ""], rooms["hl-older"]);
    }

    private sealed record Rooms(string Id, IReadOnlyList<string> PhotoRooms);

    private static async Task<Dictionary<string, string[]>> RoomsAsync(NpgsqlDataSource database)
    {
        await using var command = database.CreateCommand("""SELECT "Id", "PhotoRooms" FROM stays.listings""");
        await using var reader = await command.ExecuteReaderAsync(Ct);
        var rooms = new Dictionary<string, string[]>();
        while (await reader.ReadAsync(Ct))
        {
            rooms[reader.GetString(0)] = reader.GetFieldValue<string[]>(1);
        }

        return rooms;
    }

    private sealed record Details(
        string Id, int CheckInFrom, int? CheckInUntil, int CheckOutBy, bool SmokingAllowed, bool EventsAllowed, int? QuietHoursFrom,
        int? QuietHoursUntil, int MinNights, int WeeklyDiscount, int MonthlyDiscount, string Neighborhood, string Address,
        string CheckInInstructions, IReadOnlyList<string> Amenities);

    private static string Json(Details details) => JsonSerializer.Serialize(details);

    private async Task<NpgsqlDataSource> CreateAsync()
    {
        var name = $"stays_migration_{Guid.NewGuid():N}";
        await using var server = NpgsqlDataSource.Create(infrastructure.PostgresConnectionString);
        await ExecuteAsync(server, $"""CREATE DATABASE "{name}" """);
        return NpgsqlDataSource.Create(new NpgsqlConnectionStringBuilder(infrastructure.PostgresConnectionString) { Database = name });
    }

    private static IHost Build(NpgsqlDataSource database)
    {
        var builder = Host.CreateApplicationBuilder();
        builder.Services.AddSingleton(database);
        builder.AddStaysModuleDatabase();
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
        await scope.ServiceProvider.GetRequiredService<StaysDbContext>().GetService<IMigrator>().MigrateAsync(target, cancellationToken: Ct);
    }

    private static async Task ExecuteAsync(NpgsqlDataSource database, string sql)
    {
        await using var command = database.CreateCommand(sql);
        await command.ExecuteNonQueryAsync(Ct);
    }

    private static async Task<List<Details>> SeededAsync(NpgsqlDataSource database)
    {
        await using var command = database.CreateCommand("""
            SELECT "Id", "CheckInFrom", "CheckInUntil", "CheckOutBy", "SmokingAllowed", "EventsAllowed", "QuietHoursFrom",
                   "QuietHoursUntil", "MinNights", "WeeklyDiscount", "MonthlyDiscount", "Neighborhood", "Address",
                   "CheckInInstructions", "Amenities"
            FROM stays.listings WHERE "Id" NOT LIKE 'hl-%'
            """);
        await using var reader = await command.ExecuteReaderAsync(Ct);
        var rows = new List<Details>();
        while (await reader.ReadAsync(Ct))
        {
            int? Hour(int column) => reader.IsDBNull(column) ? null : reader.GetInt32(column);
            rows.Add(new Details(
                reader.GetString(0), reader.GetInt32(1), Hour(2), reader.GetInt32(3), reader.GetBoolean(4), reader.GetBoolean(5), Hour(6),
                Hour(7), reader.GetInt32(8), reader.GetInt32(9), reader.GetInt32(10), reader.GetString(11), reader.GetString(12),
                reader.GetString(13), reader.GetFieldValue<string[]>(14)));
        }

        return rows;
    }
}
