using System.Net;
using System.Text.Json;
using Airbnb.Api.Tests.Infrastructure;

namespace Airbnb.Api.Tests.Stays;

public sealed class StaysEndpointTests(InfrastructureFixture infrastructure)
{
    private const int SeededListings = 60;

    private static readonly string[] SecondPageOfFive = ["l6", "l7", "l8", "l9", "l10"];
    private static readonly string[] CitiesInSeedOrder =
        ["wilmington", "athens", "aspen", "malibu", "kyoto", "lisbon", "rome", "paris", "ubud", "tulum", "queenstown", "cape-town"];

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Listings_return_every_seeded_listing_in_seed_order_with_paging_meta()
    {
        var (status, body) = await infrastructure.GetJsonAsync("/api/listings?limit=100");

        Assert.Equal(HttpStatusCode.OK, status);
        // The host listings other tests create come after the seeds.
        var ids = body.Ids();
        Assert.Equal(Enumerable.Range(1, SeededListings).Select(n => $"l{n}"), ids.Take(SeededListings));
        Assert.All(ids.Skip(SeededListings), id => Assert.StartsWith("hl-", id));
        Assert.True(body.GetProperty("meta").GetProperty("total").GetInt32() >= ids.Length);
        Assert.Equal(1, body.GetProperty("meta").GetProperty("page").GetInt32());
        Assert.Equal(100, body.GetProperty("meta").GetProperty("limit").GetInt32());
    }

    [Fact]
    public async Task Listings_come_fifty_to_a_page_unless_asked_otherwise()
    {
        var (_, body) = await infrastructure.GetJsonAsync("/api/listings");

        Assert.Equal(50, body.Ids().Length);
        Assert.Equal(50, body.GetProperty("meta").GetProperty("limit").GetInt32());
    }

    [Fact]
    public async Task Listing_json_matches_the_frontend_listing_shape()
    {
        var (status, body) = await infrastructure.GetJsonAsync("/api/listings/l1");

        Assert.Equal(HttpStatusCode.OK, status);
        var listing = body.GetProperty("data");
        Assert.Equal("Cozy cabin in the pines", listing.GetProperty("title").GetString());
        Assert.Equal("Aspen", listing.GetProperty("location").GetProperty("city").GetString());
        Assert.Equal(39.1583, listing.GetProperty("location").GetProperty("lat").GetDouble());
        Assert.Equal(220m, listing.GetProperty("pricePerNight").GetDecimal());
        Assert.Equal(5, listing.GetProperty("photos").GetArrayLength());
        Assert.Equal(["Exterior", "Living room", "Kitchen", "Bedroom", "Living room"], listing.GetProperty("photoRooms").EnumerateArray().Select(room => room.GetString()));
        Assert.Equal(12, listing.GetProperty("amenities").GetArrayLength());
        Assert.False(listing.TryGetProperty("sortOrder", out _));
    }

    [Fact]
    public async Task Seeded_listings_say_how_their_stays_work_but_not_where_they_are()
    {
        // l2 is a villa guests check into themselves; at l3 (a cottage) the host lets them in.
        var villa = (await infrastructure.GetJsonAsync("/api/listings/l2")).Body.GetProperty("data");
        var cottage = (await infrastructure.GetJsonAsync("/api/listings/l3")).Body.GetProperty("data");

        Assert.Equal(3, villa.GetProperty("minNights").GetInt32());
        Assert.True(villa.GetProperty("eventsAllowed").GetBoolean());
        Assert.Equal(JsonValueKind.Null, villa.GetProperty("checkInUntil").ValueKind);
        Assert.Equal(1, cottage.GetProperty("minNights").GetInt32());
        Assert.False(cottage.GetProperty("eventsAllowed").GetBoolean());
        Assert.InRange(cottage.GetProperty("checkInUntil").GetInt32(), 20, 22);
        Assert.NotEmpty(cottage.GetProperty("neighborhood").GetString()!);
        Assert.All([villa, cottage], listing => Assert.False(listing.TryGetProperty("address", out _)));
    }

    [Theory]
    [InlineData("?location=aspen", new[] { "l1", "l6", "l8", "l15", "l28" })]
    [InlineData("?location=ASPEN&category=Cabins", new[] { "l1", "l8", "l15", "l28" })]
    [InlineData("?location=Cape%20Town", new[] { "l22", "l34", "l40", "l51", "l60" })]
    [InlineData("?minPrice=300&maxPrice=400", new[] { "l4", "l13", "l16", "l20", "l22", "l31", "l33", "l39", "l41" })]
    [InlineData("?guests=10", new[] { "l28", "l53" })]
    [InlineData("?minPrice=500&maxPrice=100", new string[0])]
    public async Task Filters_narrow_the_listings(string query, string[] expectedIds)
    {
        var (status, body) = await infrastructure.GetJsonAsync($"/api/listings{query}");

        Assert.Equal(HttpStatusCode.OK, status);
        Assert.Equal(expectedIds, body.Ids());
    }

    [Fact]
    public async Task Paging_returns_the_requested_slice_and_the_full_total()
    {
        var (status, body) = await infrastructure.GetJsonAsync("/api/listings?page=2&limit=5");

        Assert.Equal(HttpStatusCode.OK, status);
        Assert.Equal(SecondPageOfFive, body.Ids());
        Assert.True(body.GetProperty("meta").GetProperty("total").GetInt32() >= SeededListings);
    }

    [Theory]
    [InlineData("?limit=0", "Limit")]
    [InlineData("?limit=101", "Limit")]
    [InlineData("?minPrice=-5", "MinPrice")]
    [InlineData("?guests=0", "Guests")]
    [InlineData("?page=100001", "Page")]
    public async Task Out_of_range_queries_get_the_400_envelope_naming_the_field(string query, string field)
    {
        var (status, body) = await infrastructure.GetJsonAsync($"/api/listings{query}");

        Assert.Equal(HttpStatusCode.BadRequest, status);
        Assert.False(body.GetProperty("success").GetBoolean());
        Assert.StartsWith($"{field}:", body.GetProperty("error").GetString());
    }

    [Fact]
    public async Task Unknown_listing_gets_the_404_envelope()
    {
        var (status, body) = await infrastructure.GetJsonAsync("/api/listings/l999");

        Assert.Equal(HttpStatusCode.NotFound, status);
        Assert.Equal("Listing 'l999' was not found", body.GetProperty("error").GetString());
    }

    [Fact]
    public async Task Cities_return_in_seed_order_without_paging()
    {
        var (status, body) = await infrastructure.GetJsonAsync("/api/cities");

        Assert.Equal(HttpStatusCode.OK, status);
        Assert.Equal(CitiesInSeedOrder, body.Ids());
        Assert.False(body.TryGetProperty("meta", out _));
    }

    [Fact]
    public async Task Listings_are_still_served_when_redis_is_unreachable()
    {
        await using var factory = new ApiFactory(infrastructure, redisConnectionString: "127.0.0.1:1,abortConnect=false,connectTimeout=200");
        using var client = factory.CreateClient();

        using var response = await client.GetAsync("/api/listings/l1", Ct);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }
}
