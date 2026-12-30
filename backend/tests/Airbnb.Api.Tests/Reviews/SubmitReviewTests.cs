using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using Airbnb.Api.Tests.Infrastructure;

namespace Airbnb.Api.Tests.Reviews;

// Only the guest of a confirmed stay that ended in the last 14 days reviews it, once (spec 2026-12-30, phase 1).
public sealed class SubmitReviewTests(InfrastructureFixture infrastructure)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Signing_in_is_required()
    {
        await using var testbed = new ReviewTestbed(infrastructure);

        using var response = await testbed.ReviewAsync(null, ReviewTestbed.Review("any-booking"));

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task The_guest_of_a_stay_that_ended_reviews_it_under_their_own_name()
    {
        await using var testbed = new ReviewTestbed(infrastructure);
        var (stay, token) = await testbed.FinishedStayAsync(guestName: "Rosa");

        using var response = await testbed.ReviewAsync(token, ReviewTestbed.Review(stay.BookingId, rating: 4, body: "  Lovely stay.  "));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var review = (await response.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("data");
        Assert.Equal(7, Guid.Parse(review.GetProperty("id").GetString()!).Version);
        Assert.Equal("stay", review.GetProperty("subjectType").GetString());
        Assert.Equal(stay.ListingId, review.GetProperty("subjectId").GetString());
        Assert.Equal("Rosa", review.GetProperty("authorName").GetString());
        Assert.StartsWith("https://images.unsplash.com/", review.GetProperty("authorAvatar").GetString());
        Assert.Equal(4, review.GetProperty("rating").GetInt32());
        Assert.Equal("Lovely stay.", review.GetProperty("body").GetString());
        Assert.Equal(testbed.Clock.Now, review.GetProperty("createdAt").GetDateTimeOffset());
    }

    [Fact]
    public async Task A_new_review_shows_up_first_even_when_the_list_was_cached()
    {
        await using var testbed = new ReviewTestbed(infrastructure);
        var (stay, token) = await testbed.FinishedStayAsync();
        var before = await testbed.GetAsync($"/api/reviews?subjectId={stay.ListingId}"); // puts the list in the cache

        using var response = await testbed.ReviewAsync(token, ReviewTestbed.Review(stay.BookingId));
        var posted = (await response.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("data").GetProperty("id").GetString();

        var after = await testbed.GetAsync($"/api/reviews?subjectId={stay.ListingId}");
        Assert.Equal(posted, after.Ids()[0]);
        Assert.Equal(before.GetProperty("meta").GetProperty("total").GetInt32() + 1, after.GetProperty("meta").GetProperty("total").GetInt32());
    }

    [Fact]
    public async Task Reviews_open_on_the_checkout_day_and_close_14_days_later()
    {
        await using var testbed = new ReviewTestbed(infrastructure);
        var lastNight = await testbed.BookAsync();
        var checkoutDay = await testbed.BookAsync();
        var fortnight = await testbed.BookAsync();
        var tooLate = await testbed.BookAsync();

        // The clock only moves forward here, one stay at a time (each was booked months after the one before).
        await AssertConflictAsync(testbed, lastNight, lastNight.CheckOut.AddDays(-1), "stay_not_finished", "You can review this stay once it ends.");
        await AssertCreatedAsync(testbed, checkoutDay, checkoutDay.CheckOut);
        await AssertCreatedAsync(testbed, fortnight, fortnight.CheckOut.AddDays(14));
        await AssertConflictAsync(testbed, tooLate, tooLate.CheckOut.AddDays(15), "review_window_closed", "Reviews close 14 days after checkout.");
    }

    [Fact]
    public async Task A_cancelled_stay_cant_be_reviewed()
    {
        await using var testbed = new ReviewTestbed(infrastructure);
        var stay = await testbed.BookAsync();
        using var cancel = new HttpRequestMessage(HttpMethod.Post, $"/api/bookings/{stay.BookingId}/cancel").Authorized(stay.GuestToken);
        using var cancelled = await testbed.Client.SendAsync(cancel, Ct);
        Assert.Equal(HttpStatusCode.OK, cancelled.StatusCode);

        await AssertConflictAsync(testbed, stay, stay.CheckOut.AddDays(1), "not_reviewable", "Only a confirmed stay can be reviewed.");
    }

    [Fact]
    public async Task A_stay_is_reviewed_once()
    {
        await using var testbed = new ReviewTestbed(infrastructure);
        var (stay, token) = await testbed.FinishedStayAsync();
        using var first = await testbed.ReviewAsync(token, ReviewTestbed.Review(stay.BookingId));
        Assert.Equal(HttpStatusCode.Created, first.StatusCode);

        using var second = await testbed.ReviewAsync(token, ReviewTestbed.Review(stay.BookingId, rating: 1));

        Assert.Equal(HttpStatusCode.Conflict, second.StatusCode);
        Assert.Equal(Envelope.Error(second, "You've already reviewed this stay.", "already_reviewed"), await second.Content.ReadAsStringAsync(Ct));
    }

    [Fact]
    public async Task Someone_elses_booking_and_an_unknown_one_are_both_not_found()
    {
        await using var testbed = new ReviewTestbed(infrastructure);
        var (stay, _) = await testbed.FinishedStayAsync();
        var (otherToken, _, _) = await AuthHelpers.RegisterAsync(testbed.Client, "Stranger");

        foreach (var bookingId in new[] { stay.BookingId, Guid.CreateVersion7().ToString() })
        {
            using var response = await testbed.ReviewAsync(otherToken, ReviewTestbed.Review(bookingId));

            Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
            Assert.Equal(Envelope.Error(response, "Booking not found"), await response.Content.ReadAsStringAsync(Ct));
        }
    }

    [Fact]
    public async Task The_guests_own_reviews_name_their_bookings()
    {
        await using var testbed = new ReviewTestbed(infrastructure);
        var (stay, token) = await testbed.FinishedStayAsync();
        using var posted = await testbed.ReviewAsync(token, ReviewTestbed.Review(stay.BookingId, rating: 4));
        var id = (await posted.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("data").GetProperty("id").GetString();

        var mine = (await testbed.GetAsync("/api/reviews/mine", token)).GetProperty("data");

        var review = Assert.Single(mine.EnumerateArray());
        Assert.Equal(id, review.GetProperty("id").GetString());
        Assert.Equal(stay.BookingId, review.GetProperty("bookingId").GetString());
        Assert.Equal(stay.ListingId, review.GetProperty("subjectId").GetString());
        Assert.Equal(4, review.GetProperty("rating").GetInt32());
        Assert.Equal("Lovely stay.", review.GetProperty("body").GetString());
    }

    [Fact]
    public async Task Listing_your_reviews_needs_a_session()
    {
        await using var testbed = new ReviewTestbed(infrastructure);

        using var response = await testbed.Client.GetAsync("/api/reviews/mine", Ct);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    // Each value is a JSON literal that replaces one field of a valid body.
    public static TheoryData<string, string> InvalidFields => new()
    {
        { "bookingId", "\"\"" },
        { "bookingId", $"\"{new string('x', 51)}\"" },
        { "bookingId", "null" },
        { "rating", "0" },
        { "rating", "6" },
        { "cleanliness", "0" },
        { "accuracy", "6" },
        { "checkIn", "0" },
        { "communication", "6" },
        { "location", "0" },
        { "value", "6" },
        { "body", "\"   \"" },
        { "body", $"\"{new string('b', 1001)}\"" },
    };

    [Theory]
    [MemberData(nameof(InvalidFields))]
    public async Task Invalid_fields_get_the_400_envelope_naming_the_field(string field, string json)
    {
        await using var testbed = new ReviewTestbed(infrastructure);
        var (token, _, _) = await AuthHelpers.RegisterAsync(testbed.Client);
        var body = JsonNode.Parse(ReviewTestbed.Review("some-booking"))!.AsObject();
        body[field] = JsonNode.Parse(json);

        using var response = await testbed.ReviewAsync(token, body.ToJsonString());

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var envelope = await response.Content.ReadFromJsonAsync<JsonElement>(Ct);
        Assert.False(envelope.GetProperty("success").GetBoolean());
        Assert.StartsWith($"{char.ToUpperInvariant(field[0])}{field[1..]}:", envelope.GetProperty("error").GetString());
    }

    [Theory]
    [InlineData("""{"bookingId":"b","rating":4.5,"cleanliness":5,"accuracy":5,"checkIn":5,"communication":5,"location":5,"value":5,"body":"b"}""")]
    [InlineData("""{"bookingId":"b","rating":"five","cleanliness":5,"accuracy":5,"checkIn":5,"communication":5,"location":5,"value":5,"body":"b"}""")]
    [InlineData("""{not json""")]
    [InlineData("")]
    public async Task Unparsable_bodies_get_the_400_envelope(string json)
    {
        await using var testbed = new ReviewTestbed(infrastructure);
        var (token, _, _) = await AuthHelpers.RegisterAsync(testbed.Client);

        using var response = await testbed.ReviewAsync(token, json);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(Envelope.Error(response, "Bad Request"), await response.Content.ReadAsStringAsync(Ct));
    }

    private static async Task AssertCreatedAsync(ReviewTestbed testbed, BookedStay stay, DateOnly day)
    {
        var token = await testbed.MoveToAsync(stay, day);
        using var response = await testbed.ReviewAsync(token, ReviewTestbed.Review(stay.BookingId));
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
    }

    private static async Task AssertConflictAsync(ReviewTestbed testbed, BookedStay stay, DateOnly day, string code, string error)
    {
        var token = await testbed.MoveToAsync(stay, day);
        using var response = await testbed.ReviewAsync(token, ReviewTestbed.Review(stay.BookingId));
        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Equal(Envelope.Error(response, error, code), await response.Content.ReadAsStringAsync(Ct));
    }
}
