using System.Net;
using System.Text.Json;
using Airbnb.Api.Tests.Infrastructure;

namespace Airbnb.Api.Tests.Reviews;

// GET /api/reviews/summary: what the listing page shows above the review cards (spec 2026-12-30, phase 1).
public sealed class ReviewSummaryTests(InfrastructureFixture infrastructure)
{
    [Fact]
    public async Task The_summary_adds_up_the_reviews_even_when_it_was_cached_before_them()
    {
        await using var testbed = new ReviewTestbed(infrastructure);
        var first = await testbed.BookAsync();
        var second = await testbed.BookAgainAsync(first, first.CheckOut);
        var token = await testbed.MoveToAsync(first, second.CheckOut.AddDays(1));
        var path = $"/api/reviews/summary?subjectId={first.ListingId}";
        var before = (await testbed.GetAsync(path)).GetProperty("data");

        await PostAsync(testbed, token, ReviewTestbed.Review(
            first.BookingId, rating: 5, body: "Spotless and quiet.", cleanliness: 5, accuracy: 5, checkIn: 5, communication: 5, location: 4, value: 4));
        await PostAsync(testbed, token, ReviewTestbed.Review(
            second.BookingId, rating: 3, body: "Quiet, but the wifi dropped.", cleanliness: 4, accuracy: 3, checkIn: 2, communication: 4, location: 4, value: 3));

        var summary = (await testbed.GetAsync(path)).GetProperty("data");
        Assert.Equal(0, before.GetProperty("count").GetInt32());
        Assert.Equal(2, summary.GetProperty("count").GetInt32());
        Assert.Equal(4m, summary.GetProperty("average").GetDecimal());
        Assert.Equal([(5, 1), (4, 0), (3, 1), (2, 0), (1, 0)], Distribution(summary));
        var categories = summary.GetProperty("categories");
        Assert.Equal(
            [4.5m, 4m, 3.5m, 4.5m, 4m, 3.5m],
            new[] { "cleanliness", "accuracy", "checkIn", "communication", "location", "value" }.Select(name => categories.GetProperty(name).GetDecimal()));
        Assert.Equal([("Quiet", 2), ("Cleanliness", 1), ("Wi-Fi", 1)], Mentions(summary));
    }

    [Fact]
    public async Task A_seeded_listings_summary_agrees_with_its_rating_and_count()
    {
        var (_, listing) = await infrastructure.GetJsonAsync("/api/listings/l1");
        var (status, body) = await infrastructure.GetJsonAsync("/api/reviews/summary?subjectId=l1");

        Assert.Equal(HttpStatusCode.OK, status);
        var summary = body.GetProperty("data");
        Assert.Equal(listing.GetProperty("data").GetProperty("reviewCount").GetInt32(), summary.GetProperty("count").GetInt32());
        Assert.Equal(listing.GetProperty("data").GetProperty("rating").GetDecimal(), summary.GetProperty("average").GetDecimal());
        Assert.Equal(summary.GetProperty("count").GetInt32(), Distribution(summary).Sum(star => star.Count));
        Assert.NotEmpty(Mentions(summary));
    }

    [Fact]
    public async Task Experiences_have_no_category_ratings()
    {
        var (_, body) = await infrastructure.GetJsonAsync("/api/reviews/summary?subjectId=e1");

        var summary = body.GetProperty("data");
        Assert.True(summary.GetProperty("count").GetInt32() > 0);
        Assert.Equal(JsonValueKind.Null, summary.GetProperty("categories").ValueKind);
    }

    [Fact]
    public async Task A_subject_without_reviews_has_an_empty_summary()
    {
        var (status, body) = await infrastructure.GetJsonAsync("/api/reviews/summary?subjectId=nothing-here");

        Assert.Equal(HttpStatusCode.OK, status);
        var summary = body.GetProperty("data");
        Assert.Equal(0, summary.GetProperty("count").GetInt32());
        Assert.Equal(0m, summary.GetProperty("average").GetDecimal());
        Assert.Equal([(5, 0), (4, 0), (3, 0), (2, 0), (1, 0)], Distribution(summary));
        Assert.Equal(JsonValueKind.Null, summary.GetProperty("categories").ValueKind);
        Assert.Empty(Mentions(summary));
    }

    [Fact]
    public async Task The_subject_is_required()
    {
        var (status, body) = await infrastructure.GetJsonAsync("/api/reviews/summary");

        Assert.Equal(HttpStatusCode.BadRequest, status);
        Assert.StartsWith("SubjectId:", body.GetProperty("error").GetString());
    }

    private static async Task PostAsync(ReviewTestbed testbed, string token, string review)
    {
        using var response = await testbed.ReviewAsync(token, review);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
    }

    private static (int Stars, int Count)[] Distribution(JsonElement summary) =>
        summary.GetProperty("distribution").EnumerateArray().Select(star => (star.GetProperty("stars").GetInt32(), star.GetProperty("count").GetInt32())).ToArray();

    private static (string Topic, int Count)[] Mentions(JsonElement summary) =>
        summary.GetProperty("mentions").EnumerateArray().Select(mention => (mention.GetProperty("topic").GetString()!, mention.GetProperty("count").GetInt32())).ToArray();
}
