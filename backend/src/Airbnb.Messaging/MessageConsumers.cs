using System.Diagnostics;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using RabbitMQ.Client;
using RabbitMQ.Client.Events;

namespace Airbnb.Messaging;

// One consumer per registered queue. A delivery is dispatched by its AMQP type to its handler, in a scope of its own,
// and acked once the handler returns. A failure is parked in the queue's next retry queue (which hands it back after the
// delay), or, once the policy gives up, in the error queue; an unknown type or unreadable body goes straight there.
// The copy is confirmed by the broker before the original is acked, so a crash in between redelivers rather than loses.
internal sealed partial class MessageConsumers(IServiceProvider services, MessageRegistry registry, ILogger<MessageConsumers> logger)
    : BackgroundService
{
    private const ushort Prefetch = 10;
    private const string AttemptHeader = "x-attempt";

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (registry.Queues.Count == 0)
        {
            return;
        }
        var connection = services.GetRequiredService<IConnection>();
        var channels = new List<IChannel>();
        try
        {
            foreach (var queue in registry.Queues.Values)
            {
                var channel = await connection.CreateChannelAsync(
                    new CreateChannelOptions(publisherConfirmationsEnabled: true, publisherConfirmationTrackingEnabled: true),
                    stoppingToken);
                channels.Add(channel);
                await channel.BasicQosAsync(0, Prefetch, global: false, stoppingToken);
                var consumer = new AsyncEventingBasicConsumer(channel);
                consumer.ReceivedAsync += (_, delivery) => HandleAsync(channel, queue, delivery, stoppingToken);
                await channel.BasicConsumeAsync(queue.Queue, autoAck: false, consumer, stoppingToken);
            }
            await Task.Delay(Timeout.Infinite, stoppingToken);
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
            // Stopping: unacked deliveries go back to their queues when the channels close.
        }
        finally
        {
            foreach (var channel in channels)
            {
                await channel.DisposeAsync();
            }
        }
    }

    private async Task HandleAsync(IChannel channel, QueueRegistration queue, BasicDeliverEventArgs delivery, CancellationToken cancellationToken)
    {
        var name = delivery.BasicProperties.Type;
        if (name is null || !queue.Handlers.TryGetValue(name, out var handler))
        {
            await ParkAsync(channel, queue, delivery, new InvalidOperationException($"'{queue.Queue}' has no handler for '{name}'."), cancellationToken);
        }
        else if (Deserialize(delivery, handler) is not { } message)
        {
            await ParkAsync(channel, queue, delivery, new JsonException($"'{name}' body isn't a {handler.MessageType.Name}."), cancellationToken);
        }
        else
        {
            try
            {
                using var activity = MessagingTelemetry.Source.StartActivity($"{name} process", ActivityKind.Consumer, TraceParent(delivery));
                await using var scope = services.CreateAsyncScope();
                await handler.Handle(scope.ServiceProvider, message, cancellationToken);
            }
            catch (Exception exception) when (!cancellationToken.IsCancellationRequested)
            {
                await RetryOrParkAsync(channel, queue, delivery, exception, cancellationToken);
            }
        }
        await channel.BasicAckAsync(delivery.DeliveryTag, multiple: false, cancellationToken);
    }

    private static object? Deserialize(BasicDeliverEventArgs delivery, MessageHandlerRegistration handler)
    {
        try
        {
            return JsonSerializer.Deserialize(delivery.Body.Span, handler.MessageType, MessageJson.Options);
        }
        catch (JsonException)
        {
            return null;
        }
    }

    private async Task RetryOrParkAsync(IChannel channel, QueueRegistration queue, BasicDeliverEventArgs delivery, Exception exception, CancellationToken cancellationToken)
    {
        var attempt = Attempt(delivery) + 1;
        if (attempt > queue.Retries.Delays.Count || !queue.Retries.ShouldRetry(exception))
        {
            await ParkAsync(channel, queue, delivery, exception, cancellationToken);
            return;
        }
        LogRetrying(exception, delivery.BasicProperties.MessageId, delivery.BasicProperties.Type, queue.Queue, attempt);
        var properties = Copy(delivery);
        properties.Headers![AttemptHeader] = attempt;
        await channel.BasicPublishAsync("", Topology.RetryQueue(queue.Queue, attempt), mandatory: false, properties, delivery.Body, cancellationToken);
    }

    private async Task ParkAsync(IChannel channel, QueueRegistration queue, BasicDeliverEventArgs delivery, Exception exception, CancellationToken cancellationToken)
    {
        LogParked(exception, delivery.BasicProperties.MessageId, delivery.BasicProperties.Type, queue.Queue);
        var properties = Copy(delivery);
        properties.Headers!["x-exception-type"] = exception.GetType().FullName;
        properties.Headers["x-exception-message"] = exception.Message;
        await channel.BasicPublishAsync("", Topology.ErrorQueue(queue.Queue), mandatory: false, properties, delivery.Body, cancellationToken);
    }

    private static string? TraceParent(BasicDeliverEventArgs delivery) =>
        delivery.BasicProperties.Headers?.TryGetValue(MessagingTelemetry.TraceParentHeader, out var value) == true && value is byte[] bytes
            ? Encoding.UTF8.GetString(bytes)
            : null;

    private static int Attempt(BasicDeliverEventArgs delivery) =>
        delivery.BasicProperties.Headers?.TryGetValue(AttemptHeader, out var value) == true && value is not null
            ? Convert.ToInt32(value, System.Globalization.CultureInfo.InvariantCulture)
            : 0;

    private static BasicProperties Copy(BasicDeliverEventArgs delivery) =>
        new(delivery.BasicProperties)
        {
            Headers = new Dictionary<string, object?>(delivery.BasicProperties.Headers ?? new Dictionary<string, object?>()),
        };

    [LoggerMessage(Level = LogLevel.Warning, Message = "Message {MessageId} ({Name}) failed on {Queue}; retry {Attempt} scheduled")]
    private partial void LogRetrying(Exception exception, string? messageId, string? name, string queue, int attempt);

    [LoggerMessage(Level = LogLevel.Error, Message = "Message {MessageId} ({Name}) moved from {Queue} to its error queue")]
    private partial void LogParked(Exception exception, string? messageId, string? name, string queue);
}
