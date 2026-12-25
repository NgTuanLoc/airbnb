using System.Collections.Concurrent;
using System.Diagnostics;
using System.Text;
using Airbnb.Api.Tests.Infrastructure;
using Airbnb.Messaging;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using RabbitMQ.Client;

namespace Airbnb.Api.Tests.Messaging;

// What the handler does with one message (fail the first few times), and how often it ran. Each has a unique Value,
// which the test sends as the message.
public sealed class Script
{
    private static readonly ConcurrentDictionary<string, Script> Scripts = new();
    private int _failuresLeft;
    private int _calls;

    private Script(int failures) => _failuresLeft = failures;

    public string Value { get; } = Guid.NewGuid().ToString();

    public int Calls => _calls;

    // The trace the handler last ran in.
    public ActivityTraceId? TraceId { get; private set; }

    // Set: the handler signals Started, then waits for the gate before returning.
    public TaskCompletionSource? Gate { get; init; }

    public TaskCompletionSource Started { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);

    public static Script For(int failures = 0, TaskCompletionSource? gate = null)
    {
        var script = new Script(failures) { Gate = gate };
        Scripts[script.Value] = script;
        return script;
    }

    internal static async Task RunAsync(string value)
    {
        if (!Scripts.TryGetValue(value, out var script))
        {
            return;
        }
        script.TraceId = Activity.Current?.TraceId;
        Interlocked.Increment(ref script._calls);
        script.Started.TrySetResult();
        if (script.Gate is not null)
        {
            await script.Gate.Task;
        }
        if (Interlocked.Decrement(ref script._failuresLeft) >= 0)
        {
            throw new InvalidOperationException("scripted failure");
        }
    }
}

public sealed class ScriptedHandler : IMessageHandler<TestMessage>
{
    public Task HandleAsync(TestMessage message, CancellationToken cancellationToken) => Script.RunAsync(message.Value);
}

public sealed class ConsumerTests(InfrastructureFixture infrastructure)
{
    private static readonly RetryPolicy Quick = new([TimeSpan.FromMilliseconds(100), TimeSpan.FromMilliseconds(200)], _ => true);

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private async Task<MessagingTestHost> StartAsync(RetryPolicy retries)
    {
        var host = await MessagingTestHost.CreateAsync(infrastructure,
            (messaging, name) => messaging.Consume<TestMessage, ScriptedHandler>("test-message", name, bindTo: name, retries));
        await host.Host.StartAsync(Ct);
        return host;
    }

    // Straight to the queue (the default exchange), as PublishToQueue sends: these tests are about consuming, not routing.
    private static Task PublishAsync(IChannel channel, string queue, string? type, string body) =>
        channel.BasicPublishAsync("", queue, mandatory: false, new BasicProperties { Type = type, MessageId = Guid.NewGuid().ToString() },
            Encoding.UTF8.GetBytes(body), Ct).AsTask();

    private static Task PublishAsync(IChannel channel, string queue, string value) =>
        PublishAsync(channel, queue, "test-message", $$"""{"value":"{{value}}"}""");

    private static async Task EventuallyAsync(Func<bool> condition, TimeSpan timeout)
    {
        var deadline = DateTime.UtcNow + timeout;
        while (!condition() && DateTime.UtcNow < deadline)
        {
            await Task.Delay(50, Ct);
        }
    }

    // Ready messages; with the host stopped, an unacked one would be back among them.
    private static async Task<uint> CountAsync(IChannel channel, string queue) =>
        (await channel.QueueDeclarePassiveAsync(queue, Ct)).MessageCount;

    [Fact]
    public async Task A_queue_gets_only_the_types_it_consumes()
    {
        await using var host = await MessagingTestHost.CreateAsync(infrastructure, (messaging, name) => messaging
            .AddOutbox<TestDbContext>()
            .PublishToExchange<OtherMessage>("other-message", name)
            .PublishToExchange<TestMessage>("test-message", name)
            .Consume<TestMessage, ScriptedHandler>("test-message", name, bindTo: name, Quick));
        await host.Host.StartAsync(Ct);
        using var channel = await host.ChannelAsync();
        var script = Script.For();

        // Relayed in order: other-message reaches the broker first.
        await host.WithDbAsync(db =>
        {
            db.Publish(new OtherMessage("for someone else"));
            db.Publish(new TestMessage(script.Value));
            return db.SaveChangesAsync(Ct);
        });
        await EventuallyAsync(() => script.Calls > 0, TimeSpan.FromSeconds(5));

        Assert.Equal(1, script.Calls);
        Assert.Null(await MessagingTestHost.GetAsync(channel, $"{host.Name}.error", TimeSpan.FromSeconds(1)));
    }

    [Fact]
    public async Task A_consumer_the_broker_cancels_consumes_again()
    {
        await using var host = await StartAsync(Quick);
        using var channel = await host.ChannelAsync();
        var before = Script.For();
        await PublishAsync(channel, host.Name, before.Value);
        await EventuallyAsync(() => before.Calls > 0, TimeSpan.FromSeconds(5));

        // Deleting the queue cancels its consumer. What's sent before the queue is back is dropped, so send until handled:
        // within a second alone, but local CI's parallel test projects have kept the broker busy for over 10.
        await channel.QueueDeleteAsync(host.Name, cancellationToken: Ct);
        var after = Script.For();
        var deadline = DateTime.UtcNow + TimeSpan.FromSeconds(30);
        while (after.Calls == 0 && DateTime.UtcNow < deadline)
        {
            await PublishAsync(channel, host.Name, after.Value);
            await Task.Delay(200, Ct);
        }

        Assert.True(after.Calls > 0, "nothing consumes the queue any more");
    }

    [Fact]
    public async Task A_failed_message_is_retried_when_its_retry_queue_was_deleted()
    {
        await using var host = await StartAsync(Quick);
        using var channel = await host.ChannelAsync();
        await channel.QueueDeleteAsync($"{host.Name}.retry.1", cancellationToken: Ct);
        var script = Script.For(failures: 1);

        await PublishAsync(channel, host.Name, script.Value);
        await EventuallyAsync(() => script.Calls >= 2, TimeSpan.FromSeconds(5));

        Assert.Equal(2, script.Calls);
    }

    [Fact]
    public async Task A_failed_message_is_parked_when_its_error_queue_was_deleted()
    {
        await using var host = await StartAsync(Quick with { ShouldRetry = _ => false });
        using var channel = await host.ChannelAsync();
        await channel.QueueDeleteAsync($"{host.Name}.error", cancellationToken: Ct);
        var script = Script.For(failures: int.MaxValue);

        await PublishAsync(channel, host.Name, script.Value);
        await EventuallyAsync(() => script.Calls > 0, TimeSpan.FromSeconds(5));
        // Stopping waits for the handler, its parking included. Reading a missing queue throws.
        await host.Host.StopAsync(Ct);

        Assert.NotNull(await MessagingTestHost.GetAsync(channel, $"{host.Name}.error", TimeSpan.FromSeconds(5)));
    }

    [Fact]
    public async Task Stopping_logs_no_cancelled_consumer()
    {
        using var logs = new LogCapture();
        await using var host = await MessagingTestHost.CreateAsync(infrastructure,
            (messaging, name) => messaging.Consume<TestMessage, ScriptedHandler>("test-message", name, bindTo: name, Quick), logs: logs);
        await host.Host.StartAsync(Ct);

        await host.Host.StopAsync(Ct);

        Assert.DoesNotContain(logs.Entries, e => e.Level == LogLevel.Error);
    }

    [Fact]
    public async Task Handler_gets_the_message_and_it_is_acked()
    {
        await using var host = await StartAsync(Quick);
        using var channel = await host.ChannelAsync();
        var script = Script.For();

        await PublishAsync(channel, host.Name, script.Value);
        await EventuallyAsync(() => script.Calls > 0, TimeSpan.FromSeconds(5));
        await host.Host.StopAsync(Ct);

        Assert.Equal(1, script.Calls);
        Assert.Equal(0u, await CountAsync(channel, host.Name));
    }

    [Fact]
    public async Task A_handler_that_finishes_while_stopping_is_acked()
    {
        await using var host = await StartAsync(Quick);
        using var channel = await host.ChannelAsync();
        var gate = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var script = Script.For(gate: gate);

        await PublishAsync(channel, host.Name, script.Value);
        await script.Started.Task.WaitAsync(TimeSpan.FromSeconds(5), Ct);
        var stopping = host.Host.StopAsync(Ct);
        await Task.Delay(200, Ct);
        gate.SetResult();
        await stopping;

        // Acked, so not back in the queue for a second run.
        Assert.Equal(0u, await CountAsync(channel, host.Name));
    }

    [Fact]
    public async Task Failing_handler_is_retried_on_schedule_then_parked()
    {
        await using var host = await StartAsync(Quick);
        using var channel = await host.ChannelAsync();
        var script = Script.For(failures: int.MaxValue);

        await PublishAsync(channel, host.Name, script.Value);
        var parked = await MessagingTestHost.GetAsync(channel, $"{host.Name}.error", TimeSpan.FromSeconds(10));
        await host.Host.StopAsync(Ct);

        Assert.NotNull(parked);
        Assert.Equal(3, script.Calls);
        Assert.Equal(typeof(InvalidOperationException).FullName,
            Encoding.UTF8.GetString((byte[])parked.BasicProperties.Headers!["x-exception-type"]!));
        Assert.Equal(0u, await CountAsync(channel, host.Name));
        Assert.Equal(0u, await CountAsync(channel, $"{host.Name}.retry.1"));
        Assert.Equal(0u, await CountAsync(channel, $"{host.Name}.retry.2"));
    }

    [Fact]
    public async Task Handler_that_recovers_is_not_parked()
    {
        await using var host = await StartAsync(Quick);
        using var channel = await host.ChannelAsync();
        var script = Script.For(failures: 1);

        await PublishAsync(channel, host.Name, script.Value);
        await EventuallyAsync(() => script.Calls >= 2, TimeSpan.FromSeconds(5));
        await Task.Delay(500, Ct);
        await host.Host.StopAsync(Ct);

        Assert.Equal(2, script.Calls);
        Assert.Equal(0u, await CountAsync(channel, $"{host.Name}.error"));
    }

    [Fact]
    public async Task Non_retryable_exception_goes_straight_to_the_error_queue()
    {
        await using var host = await StartAsync(Quick with { ShouldRetry = _ => false });
        using var channel = await host.ChannelAsync();
        var script = Script.For(failures: int.MaxValue);

        await PublishAsync(channel, host.Name, script.Value);
        var parked = await MessagingTestHost.GetAsync(channel, $"{host.Name}.error", TimeSpan.FromSeconds(5));
        await Task.Delay(500, Ct);

        Assert.NotNull(parked);
        Assert.Equal(1, script.Calls);
    }

    [Fact]
    public async Task Unknown_type_or_bad_body_goes_to_the_error_queue()
    {
        await using var host = await StartAsync(Quick);
        using var channel = await host.ChannelAsync();
        var script = Script.For();

        await PublishAsync(channel, host.Name, "nope", """{"value":"x"}""");
        await PublishAsync(channel, host.Name, "test-message", "not json");
        await PublishAsync(channel, host.Name, script.Value);
        await EventuallyAsync(() => script.Calls > 0, TimeSpan.FromSeconds(5));
        await host.Host.StopAsync(Ct);

        Assert.Equal(1, script.Calls);
        // The broker's count can lag a moment behind its confirms.
        await EventuallyAsync(() => CountAsync(channel, $"{host.Name}.error").Result == 2, TimeSpan.FromSeconds(5));
        Assert.Equal(2u, await CountAsync(channel, $"{host.Name}.error"));
    }

    [Fact]
    public async Task A_queue_that_exists_with_other_arguments_is_reused()
    {
        var host = await MessagingTestHost.CreateAsync(infrastructure,
            (messaging, name) => messaging.Consume<TestMessage, ScriptedHandler>("test-message", name, bindTo: name, Quick));
        await using var _ = host;
        using var channel = await host.ChannelAsync();
        // As the Wolverine version declared its queues: with its native dead-letter exchange.
        await channel.QueueDeclareAsync(host.Name, durable: true, exclusive: false, autoDelete: false,
            new Dictionary<string, object?> { ["x-dead-letter-exchange"] = "wolverine-dead-letter-queue" }, cancellationToken: Ct);
        var script = Script.For();

        await host.Host.StartAsync(Ct);
        await PublishAsync(channel, host.Name, script.Value);
        await EventuallyAsync(() => script.Calls > 0, TimeSpan.FromSeconds(5));

        Assert.Equal(1, script.Calls);
    }

    [Fact]
    public void Registering_two_policies_for_one_queue_throws()
    {
        var builder = Host.CreateApplicationBuilder();
        builder.Configuration["ConnectionStrings:messaging"] = infrastructure.MessagingConnectionString;
        var messaging = builder.AddMessaging().Consume<TestMessage, ScriptedHandler>("test-message", "q", bindTo: null, Quick);

        Assert.Throws<InvalidOperationException>(() =>
            messaging.Consume<TestMessage, ScriptedHandler>("test-message", "q", bindTo: null, RetryPolicy.Long));
    }

    [Fact]
    public async Task Handler_runs_in_the_publishers_trace()
    {
        using var source = new ActivitySource("Airbnb.Api.Tests.Messaging");
        using var listener = new ActivityListener
        {
            ShouldListenTo = s => s.Name is "Airbnb.Messaging" || s == source,
            Sample = (ref ActivityCreationOptions<ActivityContext> _) => ActivitySamplingResult.AllDataAndRecorded,
        };
        ActivitySource.AddActivityListener(listener);
        await using var host = await MessagingTestHost.CreateAsync(infrastructure, (messaging, name) => messaging
            .AddOutbox<TestDbContext>()
            .PublishToExchange<TestMessage>("test-message", name)
            .Consume<TestMessage, ScriptedHandler>("test-message", name, bindTo: name, Quick));
        await host.Host.StartAsync(Ct);
        var script = Script.For();

        ActivityTraceId publisherTrace;
        using (var request = source.StartActivity("request"))
        {
            publisherTrace = request!.TraceId;
            await host.WithDbAsync(db =>
            {
                db.Publish(new TestMessage(script.Value));
                return db.SaveChangesAsync(Ct);
            });
        }
        await EventuallyAsync(() => script.Calls > 0, TimeSpan.FromSeconds(5));

        Assert.Equal(publisherTrace, script.TraceId);
    }
}
