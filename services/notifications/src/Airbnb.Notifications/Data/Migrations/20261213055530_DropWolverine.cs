using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Airbnb.Notifications.Data.Migrations;

/// <inheritdoc />
public partial class _20261213055530_DropWolverine : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        // Wolverine's tables, from before Airbnb.Messaging.
        migrationBuilder.Sql("DROP SCHEMA IF EXISTS wolverine CASCADE;");
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        // Nothing to restore: Wolverine created its own tables.
    }
}
