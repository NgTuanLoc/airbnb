using System.Diagnostics;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.Extensions.DependencyInjection;

namespace Airbnb.Messaging;

// A message waiting to go to the broker: committed with the data that caused it, deleted once the broker has it.
public sealed class OutboxMessage
{
    public Guid Id { get; init; }

    public required string Exchange { get; init; }

    public required string RoutingKey { get; init; }

    public required string Name { get; init; }

    public required string Body { get; init; }

    public string? TraceParent { get; init; }

    public DateTimeOffset CreatedAt { get; init; }
}

public static class Outbox
{
    public const string Table = "outbox_messages";

    // The outbox table, in the context's default schema.
    public static void AddOutbox(this ModelBuilder modelBuilder) =>
        modelBuilder.Entity<OutboxMessage>().ToTable(Table);

    // Saves, and commits the open transaction if there is one: what a caller that began one to publish atomically needs.
    public static async Task SaveChangesAndCommitAsync(this DbContext db, CancellationToken cancellationToken)
    {
        await db.SaveChangesAsync(cancellationToken);
        if (db.Database.CurrentTransaction is not null)
        {
            await db.Database.CommitTransactionAsync(cancellationToken);
        }
    }

    // Adds the message to the context: it commits, or rolls back, with the next SaveChanges.
    public static void Publish<T>(this DbContext db, T message) where T : notnull
    {
        var registry = db.GetService<IDbContextOptions>().FindExtension<CoreOptionsExtension>()?.ApplicationServiceProvider
            ?.GetService<MessageRegistry>()
            ?? throw new InvalidOperationException("Publishing needs a DbContext from the container of an app that called AddMessaging.");
        var route = registry.RouteFor(message.GetType());
        db.Set<OutboxMessage>().Add(new OutboxMessage
        {
            Id = Guid.CreateVersion7(),
            Exchange = route.Exchange,
            RoutingKey = route.RoutingKey,
            Name = route.Name,
            Body = JsonSerializer.Serialize(message, message.GetType(), MessageJson.Options),
            TraceParent = Activity.Current?.Id,
            CreatedAt = DateTimeOffset.UtcNow,
        });
    }
}
