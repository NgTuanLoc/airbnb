using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Airbnb.Audit.Data.Migrations;

/// <inheritdoc />
public partial class _20261225044745_Initial : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "audit_entries",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uuid", nullable: false),
                Action = table.Column<string>(type: "text", nullable: false),
                ActorId = table.Column<string>(type: "text", nullable: true),
                SubjectType = table.Column<string>(type: "text", nullable: false),
                SubjectId = table.Column<string>(type: "text", nullable: false),
                OccurredAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                RecordedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false, defaultValueSql: "now()"),
                TraceId = table.Column<string>(type: "text", nullable: true),
                Details = table.Column<string>(type: "jsonb", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_audit_entries", x => x.Id);
            });

        migrationBuilder.CreateIndex(
            name: "IX_audit_entries_ActorId_OccurredAt",
            table: "audit_entries",
            columns: new[] { "ActorId", "OccurredAt" });

        migrationBuilder.CreateIndex(
            name: "IX_audit_entries_SubjectType_SubjectId_OccurredAt",
            table: "audit_entries",
            columns: new[] { "SubjectType", "SubjectId", "OccurredAt" });

        // Append-only: whoever connects, the app included, can add entries but never change or remove one.
        migrationBuilder.Sql("""
            CREATE FUNCTION refuse_audit_change() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN
                RAISE EXCEPTION 'audit_entries is append-only: % refused', TG_OP;
            END
            $$;
            CREATE TRIGGER audit_entries_append_only BEFORE UPDATE OR DELETE ON audit_entries
                FOR EACH ROW EXECUTE FUNCTION refuse_audit_change();
            CREATE TRIGGER audit_entries_no_truncate BEFORE TRUNCATE ON audit_entries
                FOR EACH STATEMENT EXECUTE FUNCTION refuse_audit_change();
            """);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "audit_entries");
        migrationBuilder.Sql("DROP FUNCTION refuse_audit_change();");
    }
}
