namespace Airbnb.Messaging;

// What AddMessaging registered: where each published type goes, and what each queue consumes. One name per type and
// one type per name, checked as they're added, so a typo fails at startup rather than on the wire.
public sealed class MessageRegistry
{
    private readonly Dictionary<Type, string> _names = [];
    private readonly Dictionary<string, Type> _types = [];
    private readonly Dictionary<Type, Route> _routes = [];

    internal Dictionary<string, QueueRegistration> Queues { get; } = [];

    internal void AddRoute(Type type, string name, string exchange, string routingKey)
    {
        Name(type, name);
        if (!_routes.TryAdd(type, new Route(name, exchange, routingKey)))
        {
            throw new InvalidOperationException($"{type.Name} is already published.");
        }
    }

    internal Route RouteFor(Type type) =>
        _routes.TryGetValue(type, out var route)
            ? route
            : throw new InvalidOperationException($"{type.Name} isn't registered for publishing: add it in AddMessaging.");

    internal IEnumerable<string> Exchanges =>
        _routes.Values.Select(route => route.Exchange)
            .Concat(Queues.Values.Select(queue => queue.BindTo ?? ""))
            .Where(exchange => exchange.Length > 0)
            .Distinct();

    internal void Name(Type type, string name)
    {
        if ((_names.TryGetValue(type, out var known) && known != name) || (_types.TryGetValue(name, out var other) && other != type))
        {
            throw new InvalidOperationException($"'{name}' and {type.Name} must name each other only.");
        }
        _names[type] = name;
        _types[name] = type;
    }
}

internal sealed record Route(string Name, string Exchange, string RoutingKey);

internal sealed record QueueRegistration(string Queue, string? BindTo, RetryPolicy Retries)
{
    public Dictionary<string, MessageHandlerRegistration> Handlers { get; } = [];
}

internal sealed record MessageHandlerRegistration(Type MessageType, Func<IServiceProvider, object, CancellationToken, Task> Handle);
