using System.Net.Http.Json;
using System.Text.Json;
using Airbnb.Payments.Tests.Integration;
using DotNet.Testcontainers.Builders;
using DotNet.Testcontainers.Containers;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using RabbitMQ.Client;
using Testcontainers.PostgreSql;

[assembly: AssemblyFixture(typeof(PaymentsFixture))]

namespace Airbnb.Payments.Tests.Integration;

// The service against a real Postgres and AMQP broker (LavinMQ, like the AppHost); readiness by port.
public sealed class PaymentsFixture : IAsyncLifetime
{
    public const string ServiceKey = "test-service-key";
    public const string ProviderKey = "test-provider-key";
    public const string WebhookSecret = "test-webhook-secret";
    private const int AmqpPort = 5672;

    private readonly PostgreSqlContainer _postgres = new PostgreSqlBuilder("postgres:18.3").Build();

    private readonly IContainer _broker = new ContainerBuilder("cloudamqp/lavinmq:2.10.3")
        .WithPortBinding(AmqpPort, assignRandomHostPort: true)
        .WithWaitStrategy(Wait.ForUnixContainer().UntilInternalTcpPortIsAvailable(AmqpPort))
        .Build();

    public WebApplicationFactory<Program> Service { get; private set; } = null!;

    public string PostgresConnectionString => _postgres.GetConnectionString();

    public string MessagingConnectionString => $"amqp://guest:guest@{_broker.Hostname}:{_broker.GetMappedPublicPort(AmqpPort)}";

    // One for the run: every test charges its own booking ids.
    public FakeProvider Provider { get; } = new();

    public async ValueTask InitializeAsync()
    {
        await _postgres.StartAsync();
        await _broker.StartAsync();
        Service = new WebApplicationFactory<Program>().WithWebHostBuilder(builder => builder
            .UseSetting("ConnectionStrings:paymentsdb", _postgres.GetConnectionString())
            .UseSetting("ConnectionStrings:messaging", MessagingConnectionString)
            .UseSetting("Payments:ServiceKey", ServiceKey)
            .UseSetting("Payments:ProviderKey", ProviderKey)
            .UseSetting("Payments:WebhookSecret", WebhookSecret)
            .UseSetting("Payments:ProviderAttemptTimeout", "00:00:01")
            .ConfigureTestServices(services =>
                services.AddHttpClient("payment-provider").ConfigurePrimaryHttpMessageHandler(() => Provider)));
        // Starts the host: migrations, then the exchanges, the queues and their bindings.
        Service.CreateClient().Dispose();
    }

    public HttpClient Client()
    {
        var client = Service.CreateClient();
        client.DefaultRequestHeaders.Add("X-Service-Key", ServiceKey);
        return client;
    }

    // Publishes the way the monolith does: to the booking-events exchange, the identity as the AMQP type and the routing key,
    // camelCase JSON.
    public async Task PublishAsync(string type, object message, CancellationToken ct)
    {
        await using var connection = await new ConnectionFactory { Uri = new Uri(MessagingConnectionString) }.CreateConnectionAsync(ct);
        await using var channel = await connection.CreateChannelAsync(cancellationToken: ct);
        var body = JsonSerializer.SerializeToUtf8Bytes(message, JsonSerializerOptions.Web);
        var properties = new BasicProperties { Type = type, MessageId = Guid.NewGuid().ToString(), ContentType = "application/json", Persistent = true };
        await channel.BasicPublishAsync("booking-events", routingKey: type, mandatory: false, properties, body, ct);
    }

    public static async Task<JsonElement> JsonAsync(HttpResponseMessage response, CancellationToken ct) =>
        await response.Content.ReadFromJsonAsync<JsonElement>(ct);

    public async ValueTask DisposeAsync()
    {
        await Service.DisposeAsync();
        await _broker.DisposeAsync();
        await _postgres.DisposeAsync();
    }
}
