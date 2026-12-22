using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Airbnb.Modules.Stays.Data.Migrations;

/// <inheritdoc />
public partial class _20261222031138_HostListings : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<string>(
            name: "CityId",
            schema: "stays",
            table: "listings",
            type: "character varying(50)",
            maxLength: 50,
            nullable: true);

        // Every listing already there stays listed.
        migrationBuilder.AddColumn<bool>(
            name: "IsListed",
            schema: "stays",
            table: "listings",
            type: "boolean",
            nullable: false,
            defaultValue: true);

        migrationBuilder.CreateIndex(
            name: "IX_listings_HostId",
            schema: "stays",
            table: "listings",
            column: "HostId");
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropIndex(
            name: "IX_listings_HostId",
            schema: "stays",
            table: "listings");

        migrationBuilder.DropColumn(
            name: "CityId",
            schema: "stays",
            table: "listings");

        migrationBuilder.DropColumn(
            name: "IsListed",
            schema: "stays",
            table: "listings");
    }
}
