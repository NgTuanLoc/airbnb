namespace Airbnb.Messaging;

// Handles one message type from a queue. Resolved in a scope of its own per message; it must tolerate the same
// message twice (delivery is at least once).
public interface IMessageHandler<in T>
{
    Task HandleAsync(T message, CancellationToken cancellationToken);
}
