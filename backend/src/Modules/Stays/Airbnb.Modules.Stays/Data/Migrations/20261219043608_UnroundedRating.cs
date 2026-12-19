using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Airbnb.Modules.Stays.Data.Migrations;

/// <inheritdoc />
public partial class _20261219043608_UnroundedRating : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AlterColumn<decimal>(
            name: "Rating",
            schema: "stays",
            table: "listings",
            type: "numeric(18,16)",
            precision: 18,
            scale: 16,
            nullable: false,
            oldClrType: typeof(decimal),
            oldType: "numeric(3,2)",
            oldPrecision: 3,
            oldScale: 2);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AlterColumn<decimal>(
            name: "Rating",
            schema: "stays",
            table: "listings",
            type: "numeric(3,2)",
            precision: 3,
            scale: 2,
            nullable: false,
            oldClrType: typeof(decimal),
            oldType: "numeric(18,16)",
            oldPrecision: 18,
            oldScale: 16);
    }
}
