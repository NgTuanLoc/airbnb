using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Hosting;

namespace Airbnb.Messaging;

public static class MessagingExtensions
{
    // The bus over the AMQP connection named connectionName. With Messaging:Enabled false (tests against a dead
    // database), publishing still writes outbox rows but nothing relays, consumes or declares.
    public static MessagingBuilder AddMessaging(this IHostApplicationBuilder builder, string connectionName = "messaging")
    {
        // No health check: the outbox keeps events until the broker is back, so it being down mustn't make an app unready.
        builder.AddRabbitMQClient(connectionName, settings => settings.DisableHealthChecks = true);
        var registry = new MessageRegistry();
        builder.Services.AddSingleton(registry);
        var enabled = builder.Configuration.GetValue("Messaging:Enabled", true);
        if (enabled)
        {
            // First, so exchanges and queues exist before anything relays or consumes.
            builder.Services.AddHostedService<Topology>();
            builder.Services.AddHostedService<MessageConsumers>();
        }
        return new MessagingBuilder(builder.Services, registry, enabled);
    }
}

public sealed class MessagingBuilder
{
    private readonly IServiceCollection _services;
    private readonly MessageRegistry _registry;
    private readonly bool _enabled;

    internal MessagingBuilder(IServiceCollection services, MessageRegistry registry, bool enabled)
    {
        _services = services;
        _registry = registry;
        _enabled = enabled;
    }

    // To a topic exchange, with the name as the routing key: a queue bound there gets only the types it consumes.
    public MessagingBuilder PublishToExchange<T>(string name, string exchange)
    {
        _registry.AddRoute(typeof(T), name, exchange, routingKey: name);
        return this;
    }

    // Through the default exchange, straight to the queue.
    public MessagingBuilder PublishToQueue<T>(string name, string queue)
    {
        _registry.AddRoute(typeof(T), name, exchange: "", routingKey: queue);
        return this;
    }

    public MessagingBuilder AddOutbox<TDbContext>() where TDbContext : DbContext
    {
        if (_enabled)
        {
            _services.AddHostedService<OutboxRelay<TDbContext>>();
        }
        return this;
    }

    // THandler handles name on queue, bound to the exchange bindTo by that name (or fed through the default exchange when
    // null).
    // Every type a queue consumes shares the queue's retry policy.
    public MessagingBuilder Consume<T, THandler>(string name, string queue, string? bindTo, RetryPolicy retries)
        where T : notnull
        where THandler : class, IMessageHandler<T>
    {
        _registry.Name(typeof(T), name);
        if (!_registry.Queues.TryGetValue(queue, out var registration))
        {
            registration = new QueueRegistration(queue, bindTo, retries);
            _registry.Queues.Add(queue, registration);
        }
        else if (registration.Retries != retries || registration.BindTo != bindTo)
        {
            throw new InvalidOperationException($"Everything consumed from '{queue}' needs the same binding and retry policy.");
        }
        if (!registration.Handlers.TryAdd(name, new MessageHandlerRegistration(typeof(T),
                (provider, message, ct) => provider.GetRequiredService<THandler>().HandleAsync((T)message, ct))))
        {
            throw new InvalidOperationException($"'{queue}' already has a handler for '{name}'.");
        }
        _services.TryAddScoped<THandler>();
        return this;
    }
}
