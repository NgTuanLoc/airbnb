using System.Collections.Generic;
using Airbnb.SharedKernel.Persistence;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Airbnb.Modules.Stays.Data.Migrations;

/// <inheritdoc />
public partial class _20261230032615_PhotoRooms : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<List<string>>(
            name: "PhotoRooms",
            schema: "stays",
            table: "listings",
            type: "text[]",
            nullable: false,
            defaultValueSql: "'{}'::text[]");

        // Every photo saved before rooms shows none. A database seeded by an older release keeps its seed listings
        // (SeedData.InsertAsync leaves a complete set alone), so they get their rooms from the seed file; a new database has
        // no rows yet, its seeding comes after the migrations.
        migrationBuilder.Sql("""UPDATE stays.listings SET "PhotoRooms" = array_fill(''::text, ARRAY[cardinality("Photos")])""");
        migrationBuilder.Sql(SeedRoomsSql());
    }

    private static string SeedRoomsSql()
    {
        static string Text(string value) => $"'{value.Replace("'", "''", StringComparison.Ordinal)}'";

        var rows = SeedData.Load<SeededRooms>(typeof(StaysModule).Assembly, "listings.json")
            .Select(seed => $"({Text(seed.Id)}, ARRAY[{string.Join(", ", seed.PhotoRooms.Select(Text))}]::text[])");
        return $"""
            UPDATE stays.listings AS l SET "PhotoRooms" = v.rooms
            FROM (VALUES {string.Join(", ", rows)}) AS v(id, rooms)
            WHERE l."Id" = v.id;
            """;
    }

    private sealed record SeededRooms(string Id, IReadOnlyList<string> PhotoRooms);

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropColumn(
            name: "PhotoRooms",
            schema: "stays",
            table: "listings");
    }
}
