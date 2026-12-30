using System.Globalization;
using Airbnb.SharedKernel.Persistence;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Airbnb.Modules.Reviews.Data.Migrations;

/// <inheritdoc />
public partial class _20261230014443_ReviewsFromStays : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<int>(
            name: "Accuracy",
            schema: "reviews",
            table: "reviews",
            type: "integer",
            nullable: true);

        migrationBuilder.AddColumn<string>(
            name: "AuthorId",
            schema: "reviews",
            table: "reviews",
            type: "character varying(40)",
            maxLength: 40,
            nullable: true);

        migrationBuilder.AddColumn<string>(
            name: "BookingId",
            schema: "reviews",
            table: "reviews",
            type: "character varying(40)",
            maxLength: 40,
            nullable: true);

        migrationBuilder.AddColumn<int>(
            name: "CheckIn",
            schema: "reviews",
            table: "reviews",
            type: "integer",
            nullable: true);

        migrationBuilder.AddColumn<int>(
            name: "Cleanliness",
            schema: "reviews",
            table: "reviews",
            type: "integer",
            nullable: true);

        migrationBuilder.AddColumn<int>(
            name: "Communication",
            schema: "reviews",
            table: "reviews",
            type: "integer",
            nullable: true);

        migrationBuilder.AddColumn<int>(
            name: "Location",
            schema: "reviews",
            table: "reviews",
            type: "integer",
            nullable: true);

        migrationBuilder.AddColumn<int>(
            name: "Value",
            schema: "reviews",
            table: "reviews",
            type: "integer",
            nullable: true);

        migrationBuilder.CreateIndex(
            name: "IX_reviews_AuthorId",
            schema: "reviews",
            table: "reviews",
            column: "AuthorId");

        migrationBuilder.CreateIndex(
            name: "IX_reviews_BookingId",
            schema: "reviews",
            table: "reviews",
            column: "BookingId",
            unique: true);

        // The seeds' stay reviews rate the six categories now. A database seeded by an older release keeps its rows
        // (SeedData.InsertAsync leaves a complete set alone), so they get the ratings from the same file; a new database
        // has no rows yet, its seeding comes after the migrations.
        migrationBuilder.Sql(SeedCategoriesSql());
    }

    private static string SeedCategoriesSql()
    {
        var rows = SeedData.Load<SeededCategories>(typeof(ReviewsModule).Assembly, "reviews.json")
            .Where(seed => seed.Cleanliness is not null)
            .Select(seed => string.Create(
                CultureInfo.InvariantCulture,
                $"('{seed.Id.Replace("'", "''", StringComparison.Ordinal)}', {seed.Cleanliness}, {seed.Accuracy}, {seed.CheckIn}, {seed.Communication}, {seed.Location}, {seed.Value})"));
        return $"""
            UPDATE reviews.reviews AS r
            SET "Cleanliness" = v.cleanliness, "Accuracy" = v.accuracy, "CheckIn" = v.check_in,
                "Communication" = v.communication, "Location" = v.location, "Value" = v.value
            FROM (VALUES {string.Join(", ", rows)}) AS v(id, cleanliness, accuracy, check_in, communication, location, value)
            WHERE r."Id" = v.id;
            """;
    }

    private sealed record SeededCategories(
        string Id, int? Cleanliness, int? Accuracy, int? CheckIn, int? Communication, int? Location, int? Value);

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropIndex(
            name: "IX_reviews_AuthorId",
            schema: "reviews",
            table: "reviews");

        migrationBuilder.DropIndex(
            name: "IX_reviews_BookingId",
            schema: "reviews",
            table: "reviews");

        migrationBuilder.DropColumn(
            name: "Accuracy",
            schema: "reviews",
            table: "reviews");

        migrationBuilder.DropColumn(
            name: "AuthorId",
            schema: "reviews",
            table: "reviews");

        migrationBuilder.DropColumn(
            name: "BookingId",
            schema: "reviews",
            table: "reviews");

        migrationBuilder.DropColumn(
            name: "CheckIn",
            schema: "reviews",
            table: "reviews");

        migrationBuilder.DropColumn(
            name: "Cleanliness",
            schema: "reviews",
            table: "reviews");

        migrationBuilder.DropColumn(
            name: "Communication",
            schema: "reviews",
            table: "reviews");

        migrationBuilder.DropColumn(
            name: "Location",
            schema: "reviews",
            table: "reviews");

        migrationBuilder.DropColumn(
            name: "Value",
            schema: "reviews",
            table: "reviews");
    }
}
