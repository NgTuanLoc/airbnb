using System.Text.Json;
using Airbnb.Messaging;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace Airbnb.Audit.Data;

// One entry of the trail: an AuditEvent as it arrived, plus when this service stored it. Never changed or deleted (the
// table's triggers refuse it).
public sealed class AuditEntry
{
    public required Guid Id { get; init; }
    public required string Action { get; init; }
    public string? ActorId { get; init; }
    public required string SubjectType { get; init; }
    public required string SubjectId { get; init; }
    public required DateTimeOffset OccurredAt { get; init; }
    public DateTimeOffset RecordedAt { get; init; }
    public string? TraceId { get; init; }

    // JSON (jsonb): a few strings the publisher chose.
    public required string Details { get; init; }
}

// This service's own database ("audit"): nothing in it belongs to the apps that publish.
public sealed class AuditDbContext(DbContextOptions<AuditDbContext> options) : DbContext(options)
{
    public DbSet<AuditEntry> Entries => Set<AuditEntry>();

    protected override void OnModelCreating(ModelBuilder modelBuilder) =>
        modelBuilder.Entity<AuditEntry>(entry =>
        {
            entry.ToTable("audit_entries");
            entry.Property(e => e.RecordedAt).HasDefaultValueSql("now()");
            entry.Property(e => e.Details).HasColumnType("jsonb");
            // A subject's trail and an actor's, newest first.
            entry.HasIndex(e => new { e.SubjectType, e.SubjectId, e.OccurredAt });
            entry.HasIndex(e => new { e.ActorId, e.OccurredAt });
        });

    // Stores the event once, however often the broker delivers it. Npgsql writes only UTC instants.
    public Task<int> RecordAsync(AuditEvent audit, CancellationToken cancellationToken)
    {
        var occurredAt = audit.OccurredAt.ToUniversalTime();
        var details = JsonSerializer.Serialize(audit.Details ?? new Dictionary<string, string>(), MessageJson.Options);
        return Database.ExecuteSqlAsync($"""
            INSERT INTO audit_entries ("Id", "Action", "ActorId", "SubjectType", "SubjectId", "OccurredAt", "TraceId", "Details")
            VALUES ({audit.Id}, {audit.Action}, {audit.ActorId}, {audit.SubjectType}, {audit.SubjectId}, {occurredAt}, {audit.TraceId}, {details}::jsonb)
            ON CONFLICT ("Id") DO NOTHING
            """, cancellationToken);
    }
}

public sealed class AuditDbContextFactory : IDesignTimeDbContextFactory<AuditDbContext>
{
    public AuditDbContext CreateDbContext(string[] args) =>
        new(new DbContextOptionsBuilder<AuditDbContext>().UseNpgsql("Host=localhost;Database=design-time").Options);
}
