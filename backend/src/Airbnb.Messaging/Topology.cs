using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using RabbitMQ.Client;
using RabbitMQ.Client.Exceptions;

namespace Airbnb.Messaging;

// Declares, at startup, every exchange (fanout, durable) and queue the registrations name, with each queue's retry
// queues (<queue>.retry.<n>: held for the n-th delay, then dead-lettered back to <queue>) and its error queue
// (<queue>.error). A main queue that already exists is used as it is: the Wolverine version declared them with its own
// dead-letter exchange, and redeclaring one with other arguments is refused (PRECONDITION_FAILED). New ones take none.
internal sealed class Topology(IServiceProvider services, MessageRegistry registry) : IHostedService
{
    public static string RetryQueue(string queue, int attempt) => $"{queue}.retry.{attempt}";

    public static string ErrorQueue(string queue) => $"{queue}.error";

    public async Task StartAsync(CancellationToken cancellationToken)
    {
        // Resolved here, not injected: connecting is part of starting, not of building the host.
        var connection = services.GetRequiredService<IConnection>();
        await using var channel = await connection.CreateChannelAsync(cancellationToken: cancellationToken);
        foreach (var exchange in registry.Exchanges)
        {
            await channel.ExchangeDeclareAsync(exchange, ExchangeType.Fanout, durable: true, autoDelete: false, cancellationToken: cancellationToken);
        }
        foreach (var queue in registry.Queues.Values)
        {
            if (!await ExistsAsync(connection, queue.Queue, cancellationToken))
            {
                await DeclareAsync(channel, queue.Queue, null, cancellationToken);
            }
            if (queue.BindTo is not null)
            {
                await channel.QueueBindAsync(queue.Queue, queue.BindTo, "", cancellationToken: cancellationToken);
            }
            for (var attempt = 1; attempt <= queue.Retries.Delays.Count; attempt++)
            {
                await DeclareAsync(channel, RetryQueue(queue.Queue, attempt), new Dictionary<string, object?>
                {
                    ["x-message-ttl"] = (int)queue.Retries.Delays[attempt - 1].TotalMilliseconds,
                    ["x-dead-letter-exchange"] = "",
                    ["x-dead-letter-routing-key"] = queue.Queue,
                }, cancellationToken);
            }
            await DeclareAsync(channel, ErrorQueue(queue.Queue), null, cancellationToken);
        }
    }

    public Task StopAsync(CancellationToken cancellationToken) => Task.CompletedTask;

    // On a channel of its own: a passive declare of a missing queue closes its channel.
    private static async Task<bool> ExistsAsync(IConnection connection, string queue, CancellationToken cancellationToken)
    {
        await using var probe = await connection.CreateChannelAsync(cancellationToken: cancellationToken);
        try
        {
            await probe.QueueDeclarePassiveAsync(queue, cancellationToken);
            return true;
        }
        catch (OperationInterruptedException exception) when (exception.ShutdownReason?.ReplyCode == Constants.NotFound)
        {
            return false;
        }
    }

    private static Task<QueueDeclareOk> DeclareAsync(IChannel channel, string queue, IDictionary<string, object?>? arguments, CancellationToken cancellationToken) =>
        channel.QueueDeclareAsync(queue, durable: true, exclusive: false, autoDelete: false, arguments, cancellationToken: cancellationToken);
}
