using System.Diagnostics;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Airbnb.Api.Tests.Infrastructure;
using RabbitMQ.Client;

namespace Airbnb.Api.Tests.Reviews;

// The whole write flow: POST → outbox → RabbitMQ → module handler → rating update (spec §3). Stays are reviewed after a
// real booking of a fresh host listing; experiences can't be booked yet, so their test publishes the event itself.
[Collection(nameof(ReviewFlowTests))]
public sealed class ReviewFlowTests(InfrastructureFixture infrastructure)
{
    private static readonly TimeSpan DeliveryTimeout = TimeSpan.FromSeconds(20);

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    [Fact]
    public async Task A_stay_review_updates_the_listing_rating_and_count()
    {
        await using var testbed = new ReviewTestbed(infrastructure);
        var (stay, token) = await testbed.FinishedStayAsync();
        var path = $"/api/listings/{stay.ListingId}";
        var before = await GetStatsAsync(testbed.Client, path);

        await PostReviewAsync(testbed, token, stay.BookingId, rating: 1);

        var after = await WaitForStatsAsync(testbed.Client, path, stats => stats.ReviewCount == before.ReviewCount + 1);
        Assert.Equal(ExpectedRating(before, 1), after.Rating);
    }

    // Uses e10, which no read test asserts on.
    [Fact]
    public async Task An_experience_review_updates_the_experience_rating_and_count()
    {
        await using var factory = new ApiFactory(infrastructure);
        using var client = factory.CreateClient();
        var before = await GetStatsAsync(client, "/api/experiences/e10");

        await PublishReviewSubmittedAsync(subjectType: 1, "e10", rating: 2);

        var after = await WaitForStatsAsync(client, "/api/experiences/e10", stats => stats.ReviewCount == before.ReviewCount + 1);
        Assert.Equal(ExpectedRating(before, 2), after.Rating);
    }

    [Fact]
    public async Task Concurrent_reviews_of_one_listing_are_all_counted()
    {
        await using var testbed = new ReviewTestbed(infrastructure);
        var first = await testbed.BookAsync();
        var second = await testbed.BookAgainAsync(first, first.CheckOut);
        var third = await testbed.BookAgainAsync(first, second.CheckOut);
        var token = await testbed.MoveToAsync(first, third.CheckOut.AddDays(1));
        var path = $"/api/listings/{first.ListingId}";
        var before = await GetStatsAsync(testbed.Client, path);

        await Task.WhenAll(new[] { first, second, third }.Select(stay => PostReviewAsync(testbed, token, stay.BookingId, rating: 5)));

        await WaitForStatsAsync(testbed.Client, path, stats => stats.ReviewCount == before.ReviewCount + 3);
    }

    private static async Task PostReviewAsync(ReviewTestbed testbed, string token, string bookingId, int rating)
    {
        using var response = await testbed.ReviewAsync(token, ReviewTestbed.Review(bookingId, rating, body: "End to end."));
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
    }

    // Publishes the way the Reviews outbox does: to the review-events exchange, the message name as the AMQP type and the
    // routing key, camelCase JSON (the subject type as its number), persistent.
    private async Task PublishReviewSubmittedAsync(int subjectType, string subjectId, int rating)
    {
        await using var connection = await new ConnectionFactory { Uri = new Uri(infrastructure.MessagingConnectionString) }.CreateConnectionAsync(Ct);
        await using var channel = await connection.CreateChannelAsync(cancellationToken: Ct);
        await channel.ExchangeDeclareAsync("review-events", ExchangeType.Topic, durable: true, cancellationToken: Ct);
        var message = new { reviewId = Guid.CreateVersion7(), subjectType, subjectId, rating, occurredAt = DateTimeOffset.UtcNow };
        var body = JsonSerializer.SerializeToUtf8Bytes(message, JsonSerializerOptions.Web);
        var properties = new BasicProperties { Type = "review-submitted", MessageId = Guid.NewGuid().ToString(), ContentType = "application/json", Persistent = true };
        await channel.BasicPublishAsync("review-events", routingKey: "review-submitted", mandatory: false, properties, body, Ct);
    }

    private static async Task<(int ReviewCount, decimal Rating)> GetStatsAsync(HttpClient client, string path)
    {
        var item = (await client.GetFromJsonAsync<JsonElement>(path, Ct)).GetProperty("data");
        return (item.GetProperty("reviewCount").GetInt32(), item.GetProperty("rating").GetDecimal());
    }

    // The update is asynchronous (RabbitMQ in between), so poll until it lands or the timeout passes.
    private static async Task<(int ReviewCount, decimal Rating)> WaitForStatsAsync(
        HttpClient client, string path, Func<(int ReviewCount, decimal Rating), bool> isDone)
    {
        var stopwatch = Stopwatch.StartNew();
        while (true)
        {
            var stats = await GetStatsAsync(client, path);
            if (isDone(stats))
            {
                return stats;
            }

            Assert.True(stopwatch.Elapsed < DeliveryTimeout, $"{path} still shows {stats} after {DeliveryTimeout}");
            await Task.Delay(200, Ct);
        }
    }

    // What the database computes: the new average rounded to 2 places, half away from zero like Postgres round().
    private static decimal ExpectedRating((int ReviewCount, decimal Rating) before, int rating) =>
        Math.Round((before.Rating * before.ReviewCount + rating) / (before.ReviewCount + 1), 2, MidpointRounding.AwayFromZero);
}

// Every API host with messaging listens on the one shared RabbitMQ queue, so a host from a parallel test class could
// take this class's message (and only its own cache would see the update). Run alone: the only consumer while it runs.
[CollectionDefinition(nameof(ReviewFlowTests), DisableParallelization = true)]
public sealed class ReviewFlowCollection;
