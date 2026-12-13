using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using RabbitMQ.Client;

namespace Airbnb.Messaging;

// Declares, at startup, every exchange (fanout, durable) and queue the registrations name, with each queue's retry
// queues (<queue>.retry.<n>: held for the n-th delay, then dead-lettered back to <queue>) and its error queue
// (<queue>.error). Main queues take no arguments, as the Wolverine version declared them, so existing ones are reused.
internal sealed class Topology(IServiceProvider services, MessageRegistry registry) : IHostedService
{
    public static string RetryQueue(string queue, int attempt) => $"{queue}.retry.{attempt}";

    public static string ErrorQueue(string queue) => $"{queue}.error";

    public async Task StartAsync(CancellationToken cancellationToken)
    {
        // Resolved here, not injected: connecting is part of starting, not of building the host.
        await using var channel = await services.GetRequiredService<IConnection>().CreateChannelAsync(cancellationToken: cancellationToken);
        foreach (var exchange in registry.Exchanges)
        {
            await channel.ExchangeDeclareAsync(exchange, ExchangeType.Fanout, durable: true, autoDelete: false, cancellationToken: cancellationToken);
        }
        foreach (var queue in registry.Queues.Values)
        {
            await DeclareAsync(channel, queue.Queue, null, cancellationToken);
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

    private static Task DeclareAsync(IChannel channel, string queue, IDictionary<string, object?>? arguments, CancellationToken cancellationToken) =>
        channel.QueueDeclareAsync(queue, durable: true, exclusive: false, autoDelete: false, arguments, cancellationToken: cancellationToken);
}
