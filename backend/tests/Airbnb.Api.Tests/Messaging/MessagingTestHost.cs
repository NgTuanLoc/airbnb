using Airbnb.Api.Tests.Infrastructure;
using Airbnb.Messaging;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Npgsql;
using RabbitMQ.Client;

namespace Airbnb.Api.Tests.Messaging;

public sealed record TestMessage(string Value);

public sealed record OtherMessage(string Value);

public sealed class TestEntity
{
    public int Id { get; set; }

    public string Name { get; set; } = "";
}

public sealed class TestDbContext(DbContextOptions<TestDbContext> options) : DbContext(options)
{
    public DbSet<TestEntity> Entities => Set<TestEntity>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.HasDefaultSchema("messaging_tests");
        modelBuilder.AddOutbox();
    }
}

// Airbnb.Messaging in a plain host: its own database on the shared Postgres, and exchange and queue names no other
// test uses. Not started until StartAsync, so a test can bind its own queues first.
public sealed class MessagingTestHost : IAsyncDisposable
{
    private readonly InfrastructureFixture _infrastructure;
    private IConnection? _connection;

    private MessagingTestHost(InfrastructureFixture infrastructure, IHost host, string name, string database)
    {
        _infrastructure = infrastructure;
        Host = host;
        Name = name;
        Database = database;
    }

    // Unique per host: use it for exchanges and queues.
    public string Name { get; }

    // The database name: another host given it shares the outbox (two instances of one app).
    public string Database { get; }

    public IHost Host { get; }

    public static async Task<MessagingTestHost> CreateAsync(
        InfrastructureFixture infrastructure,
        Action<MessagingBuilder, string> configure,
        string? brokerConnectionString = null,
        IEnumerable<KeyValuePair<string, string?>>? settings = null,
        string? database = null,
        string? name = null,
        ILoggerProvider? logs = null)
    {
        name ??= $"test-{Guid.NewGuid():N}";
        database ??= $"messaging_{Guid.NewGuid():N}";
        var connectionString = new NpgsqlConnectionStringBuilder(infrastructure.PostgresConnectionString) { Database = database }.ConnectionString;

        var builder = Microsoft.Extensions.Hosting.Host.CreateApplicationBuilder();
        builder.Configuration["ConnectionStrings:messaging"] = brokerConnectionString ?? infrastructure.MessagingConnectionString;
        builder.Configuration["Messaging:OutboxPollInterval"] = "00:00:00.100";
        builder.Configuration.AddInMemoryCollection(settings ?? []);
        builder.Services.AddDbContext<TestDbContext>(options => options.UseNpgsql(connectionString));
        if (logs is not null)
        {
            builder.Logging.AddProvider(logs);
        }
        configure(builder.AddMessaging(), name);

        var host = builder.Build();
        await using (var scope = host.Services.CreateAsyncScope())
        {
            await scope.ServiceProvider.GetRequiredService<TestDbContext>().Database.EnsureCreatedAsync();
        }
        return new MessagingTestHost(infrastructure, host, name, database);
    }

    public async Task<T> WithDbAsync<T>(Func<TestDbContext, Task<T>> action)
    {
        await using var scope = Host.Services.CreateAsyncScope();
        return await action(scope.ServiceProvider.GetRequiredService<TestDbContext>());
    }

    public Task<int> OutboxCountAsync() =>
        WithDbAsync(db => db.Set<OutboxMessage>().CountAsync());

    // A channel of the test's own, for declaring and reading queues.
    public async Task<IChannel> ChannelAsync()
    {
        _connection ??= await new ConnectionFactory { Uri = new Uri(_infrastructure.MessagingConnectionString) }
            .CreateConnectionAsync(TestContext.Current.CancellationToken);
        return await _connection.CreateChannelAsync(cancellationToken: TestContext.Current.CancellationToken);
    }

    // A fresh queue that gets every message on the exchange ("#"), which is declared as Airbnb.Messaging declares it.
    public static async Task<string> BindQueueAsync(IChannel channel, string exchange)
    {
        var ct = TestContext.Current.CancellationToken;
        await channel.ExchangeDeclareAsync(exchange, ExchangeType.Topic, durable: true, cancellationToken: ct);
        var queue = await channel.QueueDeclareAsync($"test-{Guid.NewGuid():N}", durable: false, exclusive: false, autoDelete: true, cancellationToken: ct);
        await channel.QueueBindAsync(queue.QueueName, exchange, "#", cancellationToken: ct);
        return queue.QueueName;
    }

    public static async Task<BasicGetResult?> GetAsync(IChannel channel, string queue, TimeSpan timeout)
    {
        var deadline = DateTime.UtcNow + timeout;
        while (DateTime.UtcNow < deadline)
        {
            var result = await channel.BasicGetAsync(queue, autoAck: true, TestContext.Current.CancellationToken);
            if (result is not null)
            {
                return result;
            }
            await Task.Delay(50, TestContext.Current.CancellationToken);
        }
        return null;
    }

    public async ValueTask DisposeAsync()
    {
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(10));
        try
        {
            await Host.StopAsync(timeout.Token);
        }
        catch (OperationCanceledException)
        {
            // A relay stuck connecting to a dead broker: the host is disposed regardless.
        }
        Host.Dispose();
        if (_connection is not null)
        {
            await _connection.DisposeAsync();
        }
    }
}
