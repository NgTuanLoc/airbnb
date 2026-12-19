using System.Text;
using Airbnb.Api.Tests.Infrastructure;
using Airbnb.Messaging;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace Airbnb.Api.Tests.Messaging;

public sealed class OutboxTests(InfrastructureFixture infrastructure)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private Task<MessagingTestHost> HostAsync(string? brokerConnectionString = null) =>
        MessagingTestHost.CreateAsync(infrastructure,
            (messaging, name) => messaging.AddOutbox<TestDbContext>().PublishToExchange<TestMessage>("test-message", name),
            brokerConnectionString,
            // One connection attempt per pass, not Aspire's five with backoff.
            [new("Aspire:RabbitMQ:Client:MaxConnectRetryCount", "0")]);

    [Fact]
    public async Task Publish_commits_the_row_with_the_data()
    {
        await using var host = await HostAsync();

        await host.WithDbAsync(async db =>
        {
            db.Entities.Add(new TestEntity { Name = "a" });
            db.Publish(new TestMessage("a"));
            return await db.SaveChangesAsync(Ct);
        });

        var row = await host.WithDbAsync(db => db.Set<OutboxMessage>().SingleAsync(Ct));
        Assert.Equal("test-message", row.Name);
        Assert.Equal(host.Name, row.Exchange);
        Assert.Equal("""{"value":"a"}""", row.Body);
    }

    [Fact]
    public async Task Publish_rolls_back_with_the_data()
    {
        await using var host = await HostAsync();

        await host.WithDbAsync(async db =>
        {
            await using var transaction = await db.Database.BeginTransactionAsync(Ct);
            db.Entities.Add(new TestEntity { Name = "a" });
            db.Publish(new TestMessage("a"));
            await db.SaveChangesAsync(Ct);
            await transaction.RollbackAsync(Ct);
            return 0;
        });

        Assert.Equal(0, await host.OutboxCountAsync());
    }

    [Fact]
    public async Task Publish_of_an_unregistered_type_throws()
    {
        await using var host = await HostAsync();

        await host.WithDbAsync(db =>
        {
            Assert.Throws<InvalidOperationException>(() => db.Publish(new TestEntity()));
            return Task.FromResult(0);
        });
    }

    [Fact]
    public async Task Relay_sends_committed_rows_and_deletes_them()
    {
        await using var host = await HostAsync();
        using var channel = await host.ChannelAsync();
        var queue = await MessagingTestHost.BindQueueAsync(channel, host.Name);
        await host.Host.StartAsync(Ct);

        await host.WithDbAsync(db =>
        {
            db.Publish(new TestMessage("a"));
            return db.SaveChangesAsync(Ct);
        });

        var message = await MessagingTestHost.GetAsync(channel, queue, TimeSpan.FromSeconds(5));
        Assert.NotNull(message);
        Assert.Equal("test-message", message.BasicProperties.Type);
        Assert.Equal("application/json", message.BasicProperties.ContentType);
        Assert.False(string.IsNullOrEmpty(message.BasicProperties.MessageId));
        Assert.Equal("""{"value":"a"}""", Encoding.UTF8.GetString(message.Body.Span));
        // The broker has it before the relay commits the delete (and, under load, before it confirms).
        Assert.True(await EventuallyAsync(async () => await host.OutboxCountAsync() == 0));
    }

    [Fact]
    public async Task Two_relays_on_one_database_keep_the_order()
    {
        await using var first = await HostAsync();
        await using var second = await MessagingTestHost.CreateAsync(infrastructure,
            (messaging, name) => messaging.AddOutbox<TestDbContext>().PublishToExchange<TestMessage>("test-message", name),
            database: first.Database, name: first.Name);
        using var channel = await first.ChannelAsync();
        var queue = await MessagingTestHost.BindQueueAsync(channel, first.Name);
        await first.Host.StartAsync(Ct);
        await second.Host.StartAsync(Ct);

        var sent = Enumerable.Range(0, 300).Select(i => i.ToString(System.Globalization.CultureInfo.InvariantCulture)).ToList();
        foreach (var value in sent)
        {
            await first.WithDbAsync(db =>
            {
                db.Publish(new TestMessage(value));
                return db.SaveChangesAsync(Ct);
            });
        }

        var received = new List<string>();
        while (received.Count < sent.Count && await MessagingTestHost.GetAsync(channel, queue, TimeSpan.FromSeconds(5)) is { } message)
        {
            received.Add(System.Text.Json.JsonDocument.Parse(message.Body).RootElement.GetProperty("value").GetString()!);
        }
        Assert.Equal(sent, received);
    }

    [Fact]
    public async Task A_relay_stopped_mid_batch_sends_nothing_twice()
    {
        await using var stopping = await HostAsync();
        using var channel = await stopping.ChannelAsync();
        var queue = await MessagingTestHost.BindQueueAsync(channel, stopping.Name);
        var sent = Enumerable.Range(0, 300).Select(i => i.ToString(System.Globalization.CultureInfo.InvariantCulture)).ToList();
        await stopping.WithDbAsync(db =>
        {
            foreach (var value in sent)
            {
                db.Publish(new TestMessage(value));
            }
            return db.SaveChangesAsync(Ct);
        });

        await stopping.Host.StartAsync(Ct);
        await Task.Delay(150, Ct);
        await stopping.Host.StopAsync(Ct);
        // Another instance relays whatever is left.
        await using var other = await MessagingTestHost.CreateAsync(infrastructure,
            (messaging, name) => messaging.AddOutbox<TestDbContext>().PublishToExchange<TestMessage>("test-message", name),
            database: stopping.Database, name: stopping.Name);
        await other.Host.StartAsync(Ct);

        var received = new List<string>();
        while (await MessagingTestHost.GetAsync(channel, queue, TimeSpan.FromSeconds(3)) is { } message)
        {
            received.Add(System.Text.Json.JsonDocument.Parse(message.Body).RootElement.GetProperty("value").GetString()!);
        }
        Assert.Equal(sent, received);
    }

    private static async Task<bool> EventuallyAsync(Func<Task<bool>> condition)
    {
        var deadline = DateTime.UtcNow + TimeSpan.FromSeconds(10);
        while (!await condition() && DateTime.UtcNow < deadline)
        {
            await Task.Delay(50, Ct);
        }
        return await condition();
    }

    [Fact]
    public async Task Relay_leaves_rows_while_the_broker_is_unreachable()
    {
        // Port 1: nothing listens there. Only the relay starts: declaring the topology needs the broker.
        await using var host = await HostAsync("amqp://guest:guest@localhost:1");
        var relay = host.Host.Services.GetServices<IHostedService>().OfType<OutboxRelay<TestDbContext>>().Single();
        await host.WithDbAsync(db =>
        {
            db.Publish(new TestMessage("a"));
            return db.SaveChangesAsync(Ct);
        });

        await relay.StartAsync(Ct);
        await Task.Delay(TimeSpan.FromSeconds(2), Ct);

        Assert.Equal(1, await host.OutboxCountAsync());
        Assert.False(relay.ExecuteTask?.IsFaulted ?? false);
    }
}
