using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Airbnb.Api.Tests.Infrastructure;

// The API against the shared test containers; a test overrides a connection string to simulate a dead dependency.
public sealed class ApiFactory(
    InfrastructureFixture infrastructure,
    string? postgresConnectionString = null,
    string? redisConnectionString = null,
    bool withMessaging = true) : WebApplicationFactory<Program>
{
    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder
            .UseSetting("ConnectionStrings:airbnb", postgresConnectionString ?? infrastructure.PostgresConnectionString)
            .UseSetting("ConnectionStrings:redis", redisConnectionString ?? infrastructure.RedisConnectionString)
            .UseSetting("ConnectionStrings:messaging", infrastructure.MessagingConnectionString)
            .UseSetting("ConnectionStrings:blobs", infrastructure.BlobConnectionString)
            .UseSetting("ConnectionStrings:kafka", infrastructure.KafkaBootstrapAddress)
            // Off unless a test asks for it: every host running it would join the same consumer group.
            .UseSetting("Insights:Projection:Enabled", "false")
            // Off unless a test asks for it: it settles every pending booking in the shared database.
            .UseSetting("Bookings:Payments:ReconcilerEnabled", "false")
            // The API refuses to start without it; booking tests answer with FakePaymentService.
            .UseSetting("Payments:ServiceKey", FakePaymentService.ServiceKey)
            // Tests that point the API at a dead database switch messaging off: no relays, consumers or topology.
            .UseSetting("Messaging:Enabled", withMessaging ? "true" : "false");
    }
}
