using System.Globalization;
using Airbnb.SharedKernel.Persistence;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Airbnb.Modules.Stays.Data.Migrations;

/// <inheritdoc />
public partial class _20261230024539_ListingDetails : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<string>(
            name: "Address",
            schema: "stays",
            table: "listings",
            type: "character varying(200)",
            maxLength: 200,
            nullable: false,
            defaultValue: "");

        migrationBuilder.AddColumn<int>(
            name: "CheckInFrom",
            schema: "stays",
            table: "listings",
            type: "integer",
            nullable: false,
            defaultValue: 15);

        migrationBuilder.AddColumn<string>(
            name: "CheckInInstructions",
            schema: "stays",
            table: "listings",
            type: "character varying(1000)",
            maxLength: 1000,
            nullable: false,
            defaultValue: "");

        migrationBuilder.AddColumn<int>(
            name: "CheckInUntil",
            schema: "stays",
            table: "listings",
            type: "integer",
            nullable: true);

        migrationBuilder.AddColumn<int>(
            name: "CheckOutBy",
            schema: "stays",
            table: "listings",
            type: "integer",
            nullable: false,
            defaultValue: 11);

        migrationBuilder.AddColumn<bool>(
            name: "EventsAllowed",
            schema: "stays",
            table: "listings",
            type: "boolean",
            nullable: false,
            defaultValue: false);

        migrationBuilder.AddColumn<int>(
            name: "MinNights",
            schema: "stays",
            table: "listings",
            type: "integer",
            nullable: false,
            defaultValue: 1);

        migrationBuilder.AddColumn<int>(
            name: "MonthlyDiscount",
            schema: "stays",
            table: "listings",
            type: "integer",
            nullable: false,
            defaultValue: 0);

        migrationBuilder.AddColumn<string>(
            name: "Neighborhood",
            schema: "stays",
            table: "listings",
            type: "character varying(500)",
            maxLength: 500,
            nullable: false,
            defaultValue: "");

        migrationBuilder.AddColumn<int>(
            name: "QuietHoursFrom",
            schema: "stays",
            table: "listings",
            type: "integer",
            nullable: true);

        migrationBuilder.AddColumn<int>(
            name: "QuietHoursUntil",
            schema: "stays",
            table: "listings",
            type: "integer",
            nullable: true);

        migrationBuilder.AddColumn<bool>(
            name: "SmokingAllowed",
            schema: "stays",
            table: "listings",
            type: "boolean",
            nullable: false,
            defaultValue: false);

        migrationBuilder.AddColumn<int>(
            name: "WeeklyDiscount",
            schema: "stays",
            table: "listings",
            type: "integer",
            nullable: false,
            defaultValue: 0);

        // Host listings take the defaults above (check-in from 15:00, checkout by 11:00, a night's minimum). A database
        // seeded by an older release keeps its seed listings (SeedData.InsertAsync leaves a complete set alone), so they
        // get their details from the seed file, the safety amenities included; a new database has no rows yet, its seeding
        // comes after the migrations.
        migrationBuilder.Sql(SeedDetailsSql());
    }

    private static string SeedDetailsSql()
    {
        static string Text(string value) => $"'{value.Replace("'", "''", StringComparison.Ordinal)}'";
        static string Hour(int? hour) => hour?.ToString(CultureInfo.InvariantCulture) ?? "NULL::integer";
        static string Flag(bool value) => value ? "TRUE" : "FALSE";

        var rows = SeedData.Load<SeededDetails>(typeof(StaysModule).Assembly, "listings.json").Select(seed => string.Create(
            CultureInfo.InvariantCulture,
            $"({Text(seed.Id)}, ARRAY[{string.Join(", ", seed.Amenities.Select(Text))}]::text[], {seed.CheckInFrom}, {Hour(seed.CheckInUntil)}, {seed.CheckOutBy}, {Flag(seed.SmokingAllowed)}, {Flag(seed.EventsAllowed)}, {Hour(seed.QuietHoursFrom)}, {Hour(seed.QuietHoursUntil)}, {seed.MinNights}, {seed.WeeklyDiscount}, {seed.MonthlyDiscount}, {Text(seed.Neighborhood)}, {Text(seed.Address)}, {Text(seed.CheckInInstructions)})"));
        return $"""
            UPDATE stays.listings AS l
            SET "Amenities" = v.amenities, "CheckInFrom" = v.check_in_from, "CheckInUntil" = v.check_in_until,
                "CheckOutBy" = v.check_out_by, "SmokingAllowed" = v.smoking_allowed, "EventsAllowed" = v.events_allowed,
                "QuietHoursFrom" = v.quiet_hours_from, "QuietHoursUntil" = v.quiet_hours_until, "MinNights" = v.min_nights,
                "WeeklyDiscount" = v.weekly_discount, "MonthlyDiscount" = v.monthly_discount, "Neighborhood" = v.neighborhood,
                "Address" = v.address, "CheckInInstructions" = v.check_in_instructions
            FROM (VALUES {string.Join(", ", rows)}) AS v(id, amenities, check_in_from, check_in_until, check_out_by,
                smoking_allowed, events_allowed, quiet_hours_from, quiet_hours_until, min_nights, weekly_discount,
                monthly_discount, neighborhood, address, check_in_instructions)
            WHERE l."Id" = v.id;
            """;
    }

    private sealed record SeededDetails(
        string Id, IReadOnlyList<string> Amenities, int CheckInFrom, int? CheckInUntil, int CheckOutBy, bool SmokingAllowed,
        bool EventsAllowed, int? QuietHoursFrom, int? QuietHoursUntil, int MinNights, int WeeklyDiscount, int MonthlyDiscount,
        string Neighborhood, string Address, string CheckInInstructions);

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropColumn(
            name: "Address",
            schema: "stays",
            table: "listings");

        migrationBuilder.DropColumn(
            name: "CheckInFrom",
            schema: "stays",
            table: "listings");

        migrationBuilder.DropColumn(
            name: "CheckInInstructions",
            schema: "stays",
            table: "listings");

        migrationBuilder.DropColumn(
            name: "CheckInUntil",
            schema: "stays",
            table: "listings");

        migrationBuilder.DropColumn(
            name: "CheckOutBy",
            schema: "stays",
            table: "listings");

        migrationBuilder.DropColumn(
            name: "EventsAllowed",
            schema: "stays",
            table: "listings");

        migrationBuilder.DropColumn(
            name: "MinNights",
            schema: "stays",
            table: "listings");

        migrationBuilder.DropColumn(
            name: "MonthlyDiscount",
            schema: "stays",
            table: "listings");

        migrationBuilder.DropColumn(
            name: "Neighborhood",
            schema: "stays",
            table: "listings");

        migrationBuilder.DropColumn(
            name: "QuietHoursFrom",
            schema: "stays",
            table: "listings");

        migrationBuilder.DropColumn(
            name: "QuietHoursUntil",
            schema: "stays",
            table: "listings");

        migrationBuilder.DropColumn(
            name: "SmokingAllowed",
            schema: "stays",
            table: "listings");

        migrationBuilder.DropColumn(
            name: "WeeklyDiscount",
            schema: "stays",
            table: "listings");
    }
}
