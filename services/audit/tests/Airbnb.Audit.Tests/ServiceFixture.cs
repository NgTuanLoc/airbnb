using System.Net.Http.Json;
using System.Text.Json;
using Airbnb.Audit.Tests;
using Airbnb.Messaging;
using DotNet.Testcontainers.Builders;
using DotNet.Testcontainers.Containers;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Npgsql;
using RabbitMQ.Client;
using Testcontainers.PostgreSql;

[assembly: AssemblyFixture(typeof(ServiceFixture))]

namespace Airbnb.Audit.Tests;

// The service against real infrastructure: Postgres and an AMQP broker (LavinMQ, like the AppHost), started one after
// the other and checked by port (log checks fail when the host and Docker clocks disagree).
public sealed class ServiceFixture : IAsyncLifetime
{
    public const string ServiceKey = "test-service-key";
    private const int AmqpPort = 5672;
    private static readonly TimeSpan RecordTimeout = TimeSpan.FromSeconds(20);

    private readonly PostgreSqlContainer _postgres = new PostgreSqlBuilder("postgres:18.3").Build();

    private readonly IContainer _broker = new ContainerBuilder("cloudamqp/lavinmq:2.10.3")
        .WithPortBinding(AmqpPort, assignRandomHostPort: true)
        .WithWaitStrategy(Wait.ForUnixContainer().UntilInternalTcpPortIsAvailable(AmqpPort))
        .Build();

    public WebApplicationFactory<Program> Service { get; private set; } = null!;

    private string MessagingConnectionString => $"amqp://guest:guest@{_broker.Hostname}:{_broker.GetMappedPublicPort(AmqpPort)}";

    public async ValueTask InitializeAsync()
    {
        await _postgres.StartAsync();
        await _broker.StartAsync();
        Service = Factory(ServiceKey);
        // Starts the host: the migration, then the queue and its binding to the audit-events exchange.
        Service.CreateClient().Dispose();
    }

    public WebApplicationFactory<Program> Factory(string? serviceKey) =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder
                .UseSetting("ConnectionStrings:auditdb", _postgres.GetConnectionString())
                .UseSetting("ConnectionStrings:messaging", MessagingConnectionString);
            if (serviceKey is not null)
            {
                builder.UseSetting("Audit:ServiceKey", serviceKey);
            }
        });

    // Publishes the way every app's outbox relay does: to the audit-events exchange, the message name as the AMQP type and
    // the routing key, camelCase JSON. One channel, so the service consumes them in this order.
    public async Task PublishAsync(IEnumerable<AuditEvent> events, CancellationToken ct)
    {
        await using var connection = await new ConnectionFactory { Uri = new Uri(MessagingConnectionString) }.CreateConnectionAsync(ct);
        await using var channel = await connection.CreateChannelAsync(cancellationToken: ct);
        foreach (var audit in events)
        {
            var body = JsonSerializer.SerializeToUtf8Bytes(audit, MessageJson.Options);
            var properties = new BasicProperties { Type = AuditEvent.Name, MessageId = Guid.NewGuid().ToString(), ContentType = "application/json", Persistent = true };
            await channel.BasicPublishAsync(AuditEvent.Exchange, routingKey: AuditEvent.Name, mandatory: false, properties, body, ct);
        }
    }

    // GET /entries with the service key.
    public async Task<List<Entry>> EntriesAsync(string query, CancellationToken ct)
    {
        using var client = Service.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Get, $"/entries?{query}");
        request.Headers.Add("X-Service-Key", ServiceKey);
        using var response = await client.SendAsync(request, ct);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<List<Entry>>(ct))!;
    }

    // The subject's entries once there are at least `expected` of them (events are consumed in the background).
    public async Task<List<Entry>> WaitForEntriesAsync(string subjectId, int expected, CancellationToken ct)
    {
        var deadline = DateTime.UtcNow + RecordTimeout;
        List<Entry> found;
        do
        {
            found = await EntriesAsync($"subjectId={Uri.EscapeDataString(subjectId)}", ct);
            if (found.Count >= expected)
            {
                return found;
            }
            await Task.Delay(100, ct);
        }
        while (DateTime.UtcNow < deadline);
        Assert.Fail($"Expected {expected} entries for {subjectId}, got {found.Count}");
        return found;
    }

    // Straight to the service's database, as someone with access to it would; @id is the entry's id.
    public async Task ExecuteAsync(string sql, Guid id, CancellationToken ct)
    {
        await using var connection = new NpgsqlConnection(_postgres.GetConnectionString());
        await connection.OpenAsync(ct);
        await using var command = new NpgsqlCommand(sql, connection);
        command.Parameters.AddWithValue("id", id);
        await command.ExecuteNonQueryAsync(ct);
    }

    public async ValueTask DisposeAsync()
    {
        await Service.DisposeAsync();
        await _broker.DisposeAsync();
        await _postgres.DisposeAsync();
    }
}

public sealed record Entry(
    Guid Id,
    string Action,
    string? ActorId,
    string SubjectType,
    string SubjectId,
    DateTimeOffset OccurredAt,
    DateTimeOffset RecordedAt,
    string? TraceId,
    Dictionary<string, string> Details);
