using System.Diagnostics;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using RabbitMQ.Client;

namespace Airbnb.Messaging;

// Sends a context's committed outbox rows to the broker, oldest first, and deletes each batch once the broker has
// confirmed it. SKIP LOCKED lets several instances relay at once; a broker that's down leaves the rows for the next pass.
public sealed partial class OutboxRelay<TDbContext>(
    IServiceProvider services, IConfiguration configuration, ILogger<OutboxRelay<TDbContext>> logger) : BackgroundService
    where TDbContext : DbContext
{
    private const int BatchSize = 100;

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(configuration.GetValue("Messaging:OutboxPollInterval", TimeSpan.FromMilliseconds(500)));
        IChannel? channel = null;
        try
        {
            do
            {
                try
                {
                    channel ??= await services.GetRequiredService<IConnection>().CreateChannelAsync(
                        new CreateChannelOptions(publisherConfirmationsEnabled: true, publisherConfirmationTrackingEnabled: true),
                        stoppingToken);
                    while (await RelayBatchAsync(channel, stoppingToken) == BatchSize)
                    {
                    }
                }
                catch (Exception exception) when (!stoppingToken.IsCancellationRequested)
                {
                    LogRelayFailed(exception, typeof(TDbContext).Name);
                    if (channel is not null)
                    {
                        await channel.DisposeAsync();
                        channel = null;
                    }
                }
            }
            while (await timer.WaitForNextTickAsync(stoppingToken));
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
            // Stopping.
        }
        finally
        {
            if (channel is not null)
            {
                await channel.DisposeAsync();
            }
        }
    }

    private async Task<int> RelayBatchAsync(IChannel channel, CancellationToken cancellationToken)
    {
        await using var scope = services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<TDbContext>();
        var schema = db.Model.FindEntityType(typeof(OutboxMessage))!.GetSchema();
        var table = schema is null ? $"\"{Outbox.Table}\"" : $"\"{schema}\".\"{Outbox.Table}\"";

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
#pragma warning disable EF1002 // The table name comes from the model, not from input.
        var rows = await db.Set<OutboxMessage>()
            .FromSqlRaw($"SELECT * FROM {table} ORDER BY \"CreatedAt\" LIMIT {BatchSize} FOR UPDATE SKIP LOCKED")
            .ToListAsync(cancellationToken);
#pragma warning restore EF1002
        foreach (var row in rows)
        {
            using var activity = MessagingTelemetry.Source.StartActivity($"{row.Name} publish", ActivityKind.Producer, row.TraceParent);
            var traceParent = activity?.Id ?? row.TraceParent;
            var properties = new BasicProperties
            {
                Type = row.Name,
                MessageId = row.Id.ToString(),
                ContentType = "application/json",
                DeliveryMode = DeliveryModes.Persistent,
                Headers = traceParent is null ? null : new Dictionary<string, object?> { [MessagingTelemetry.TraceParentHeader] = traceParent },
            };
            // Awaited with confirmation tracking on: returns once the broker has the message, throws if it refused it.
            await channel.BasicPublishAsync(row.Exchange, row.RoutingKey, mandatory: false, properties, Encoding.UTF8.GetBytes(row.Body), cancellationToken);
        }
        db.Set<OutboxMessage>().RemoveRange(rows);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return rows.Count;
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Relaying {Context}'s outbox failed; retrying on the next pass")]
    private partial void LogRelayFailed(Exception exception, string context);
}
