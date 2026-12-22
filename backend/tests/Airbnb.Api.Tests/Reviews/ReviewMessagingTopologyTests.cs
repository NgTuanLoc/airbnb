using Airbnb.Api.Tests.Infrastructure;
using RabbitMQ.Client;
using RabbitMQ.Client.Exceptions;

namespace Airbnb.Api.Tests.Reviews;

// Pins the topology the flow tests can't see: ReviewSubmitted goes to the "review-events" exchange, and each module's
// rating handler reads its own durable queue, so one failing never blocks or re-runs the other, and a crash loses neither.
public sealed class ReviewMessagingTopologyTests(InfrastructureFixture infrastructure)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Each_rating_handler_has_its_own_durable_queue()
    {
        await using var factory = new ApiFactory(infrastructure);
        using var client = factory.CreateClient();
        await using var connection = await new ConnectionFactory { Uri = new Uri(infrastructure.MessagingConnectionString) }
            .CreateConnectionAsync(Ct);

        foreach (var queue in new[] { "stays.review-submitted", "experiences.review-submitted" })
        {
            await using var channel = await connection.CreateChannelAsync(cancellationToken: Ct);
            // Passive: fails (closing the channel) unless the API declared it. Redeclaring it durable with no arguments
            // succeeds only if that's what it is.
            await channel.QueueDeclarePassiveAsync(queue, Ct);
            var declared = await channel.QueueDeclareAsync(queue, durable: true, exclusive: false, autoDelete: false, cancellationToken: Ct);
            Assert.Equal(queue, declared.QueueName);
        }
        await using (var channel = await connection.CreateChannelAsync(cancellationToken: Ct))
        {
            await channel.ExchangeDeclarePassiveAsync("review-events", Ct);
        }
    }

    [Fact]
    public async Task The_old_shared_queue_is_not_declared()
    {
        await using var factory = new ApiFactory(infrastructure);
        using var client = factory.CreateClient();
        await using var connection = await new ConnectionFactory { Uri = new Uri(infrastructure.MessagingConnectionString) }
            .CreateConnectionAsync(Ct);
        await using var channel = await connection.CreateChannelAsync(cancellationToken: Ct);

        await Assert.ThrowsAsync<OperationInterruptedException>(() => channel.QueueDeclarePassiveAsync("reviews.review-submitted", Ct));
    }
}
