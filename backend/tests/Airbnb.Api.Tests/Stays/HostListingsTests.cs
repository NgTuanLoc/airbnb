using System.Net;
using System.Text.Json;
using Airbnb.Api.Tests.Infrastructure;
using static Airbnb.Api.Tests.Infrastructure.HostListingRequests;

namespace Airbnb.Api.Tests.Stays;

public sealed class HostListingsTests(InfrastructureFixture infrastructure)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    // Every page of it: the tests' listings default to Lisbon and pile up in the shared database, and the newest comes last.
    private static async Task<JsonElement[]> SearchLisbonAsync(HttpClient client)
    {
        const int limit = 100;
        var found = new List<JsonElement>();
        for (var page = 1; ; page++)
        {
            using var response = await SendAsync(client, HttpMethod.Get, $"/api/listings?location=lisbon&page={page}&limit={limit}", token: null);
            var listings = (await DataAsync(response)).EnumerateArray().ToArray();
            found.AddRange(listings);
            if (listings.Length < limit) return [.. found];
        }
    }

    private static async Task<string[]> SearchLisbonIdsAsync(HttpClient client) =>
        [.. (await SearchLisbonAsync(client)).Select(listing => listing.GetProperty("id").GetString()!)];

    private static async Task<JsonElement> GetListingAsync(HttpClient client, string id)
    {
        using var response = await SendAsync(client, HttpMethod.Get, $"/api/listings/{id}", token: null);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await DataAsync(response);
    }

    [Fact]
    public async Task A_new_listing_is_listed_where_guests_search()
    {
        await using var factory = new ApiFactory(infrastructure);
        using var client = factory.CreateClient();
        var host = await AuthHelpers.RegisterAsync(client);

        var created = await CreateAsync(client, host.Token);

        var id = created.GetProperty("id").GetString()!;
        Assert.Matches("^hl-[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$", id);
        Assert.Equal("listed", created.GetProperty("status").GetString());
        Assert.Equal("lisbon", created.GetProperty("cityId").GetString());
        Assert.Equal(host.UserId, created.GetProperty("hostId").GetString());
        Assert.Equal(120m, created.GetProperty("pricePerNight").GetDecimal());
        Assert.Equal(0, created.GetProperty("reviewCount").GetInt32());
        var location = created.GetProperty("location");
        Assert.Equal("Lisbon", location.GetProperty("city").GetString());
        Assert.Equal("Portugal", location.GetProperty("country").GetString());
        Assert.InRange(location.GetProperty("lat").GetDouble(), 38.70, 38.74);
        Assert.InRange(location.GetProperty("lng").GetDouble(), -9.16, -9.12);
        Assert.Equal("Sunny loft by the river", (await GetListingAsync(client, id)).GetProperty("title").GetString());
        Assert.Contains(id, await SearchLisbonIdsAsync(client));
    }

    [Fact]
    public async Task A_listing_says_how_the_stay_works_and_only_its_host_sees_where_it_is()
    {
        await using var factory = new ApiFactory(infrastructure);
        using var client = factory.CreateClient();
        var host = await AuthHelpers.RegisterAsync(client);
        var stranger = await AuthHelpers.RegisterAsync(client);
        var input = Input();
        input["checkInFrom"] = 16;
        input["checkInUntil"] = 22;
        input["checkOutBy"] = 10;
        input["smokingAllowed"] = true;
        input["quietHoursFrom"] = 22;
        input["quietHoursUntil"] = 7;
        input["minNights"] = 2;
        input["weeklyDiscount"] = 10;
        input["monthlyDiscount"] = 25;
        input["address"] = "  Rua das Flores 12, Lisbon  ";
        input["checkInInstructions"] = " The lockbox code is 4821. ";

        var created = await CreateAsync(client, host.Token, input);
        var id = created.GetProperty("id").GetString()!;
        var listing = await GetListingAsync(client, id);
        var found = (await SearchLisbonAsync(client)).Single(l => l.GetProperty("id").GetString() == id);
        using var own = await SendAsync(client, HttpMethod.Get, $"/api/host/listings/{id}", host.Token);
        using var theirs = await SendAsync(client, HttpMethod.Get, $"/api/host/listings/{id}", stranger.Token);

        Assert.Equal(
            (16, 22, 10, true, false, 22, 7, 2, 10, 25),
            (listing.GetProperty("checkInFrom").GetInt32(), listing.GetProperty("checkInUntil").GetInt32(), listing.GetProperty("checkOutBy").GetInt32(),
                listing.GetProperty("smokingAllowed").GetBoolean(), listing.GetProperty("eventsAllowed").GetBoolean(),
                listing.GetProperty("quietHoursFrom").GetInt32(), listing.GetProperty("quietHoursUntil").GetInt32(),
                listing.GetProperty("minNights").GetInt32(), listing.GetProperty("weeklyDiscount").GetInt32(), listing.GetProperty("monthlyDiscount").GetInt32()));
        Assert.Equal("Chiado: cafés, bookshops and the tram up the hill.", listing.GetProperty("neighborhood").GetString());
        foreach (var guestsView in new[] { listing, found })
        {
            Assert.False(guestsView.TryGetProperty("address", out _));
            Assert.False(guestsView.TryGetProperty("checkInInstructions", out _));
        }
        Assert.Equal("Rua das Flores 12, Lisbon", created.GetProperty("address").GetString());
        Assert.Equal(HttpStatusCode.OK, own.StatusCode);
        var mine = await DataAsync(own);
        Assert.Equal("Rua das Flores 12, Lisbon", mine.GetProperty("address").GetString());
        Assert.Equal("The lockbox code is 4821.", mine.GetProperty("checkInInstructions").GetString());
        Assert.Equal(HttpStatusCode.NotFound, theirs.StatusCode);
        Assert.Equal("Listing not found", await ErrorAsync(theirs));
    }

    [Fact]
    public async Task An_unlisted_listing_leaves_the_search_but_keeps_its_page()
    {
        await using var factory = new ApiFactory(infrastructure);
        using var client = factory.CreateClient();
        var host = await AuthHelpers.RegisterAsync(client);
        var id = (await CreateAsync(client, host.Token)).GetProperty("id").GetString()!;

        using var unlisted = await SendAsync(client, HttpMethod.Patch, $"/api/host/listings/{id}/status", host.Token, new { status = "unlisted" });

        Assert.Equal(HttpStatusCode.OK, unlisted.StatusCode);
        Assert.Equal("unlisted", (await DataAsync(unlisted)).GetProperty("status").GetString());
        Assert.DoesNotContain(id, await SearchLisbonIdsAsync(client));
        Assert.Equal("unlisted", (await GetListingAsync(client, id)).GetProperty("status").GetString());

        using var listed = await SendAsync(client, HttpMethod.Patch, $"/api/host/listings/{id}/status", host.Token, new { status = "listed" });
        Assert.Equal(HttpStatusCode.OK, listed.StatusCode);
        Assert.Contains(id, await SearchLisbonIdsAsync(client));
    }

    [Fact]
    public async Task An_update_keeps_the_status_and_moves_the_pin_only_with_the_city()
    {
        await using var factory = new ApiFactory(infrastructure);
        using var client = factory.CreateClient();
        var host = await AuthHelpers.RegisterAsync(client);
        var created = await CreateAsync(client, host.Token);
        var id = created.GetProperty("id").GetString()!;
        (await SendAsync(client, HttpMethod.Patch, $"/api/host/listings/{id}/status", host.Token, new { status = "unlisted" })).Dispose();

        using var renamed = await SendAsync(client, HttpMethod.Put, $"/api/host/listings/{id}", host.Token, Input(title: "Quiet loft by the river"));
        var afterRename = await DataAsync(renamed);
        using var moved = await SendAsync(client, HttpMethod.Put, $"/api/host/listings/{id}", host.Token, Input(cityId: "kyoto"));
        var afterMove = await DataAsync(moved);

        Assert.Equal(HttpStatusCode.OK, renamed.StatusCode);
        Assert.Equal("Quiet loft by the river", afterRename.GetProperty("title").GetString());
        Assert.Equal("unlisted", afterRename.GetProperty("status").GetString());
        Assert.Equal(created.GetProperty("location").ToString(), afterRename.GetProperty("location").ToString());
        Assert.Equal("Kyoto", afterMove.GetProperty("location").GetProperty("city").GetString());
        Assert.InRange(afterMove.GetProperty("location").GetProperty("lat").GetDouble(), 34.99, 35.03);
        Assert.Equal("kyoto", afterMove.GetProperty("cityId").GetString());
    }

    [Fact]
    public async Task A_host_sees_their_own_listings_newest_first_whatever_their_status()
    {
        await using var factory = new ApiFactory(infrastructure);
        using var client = factory.CreateClient();
        var host = await AuthHelpers.RegisterAsync(client);
        var first = (await CreateAsync(client, host.Token)).GetProperty("id").GetString()!;
        var second = (await CreateAsync(client, host.Token, Input(title: "Second loft by the river"))).GetProperty("id").GetString()!;
        (await SendAsync(client, HttpMethod.Patch, $"/api/host/listings/{first}/status", host.Token, new { status = "unlisted" })).Dispose();

        using var response = await SendAsync(client, HttpMethod.Get, "/api/host/listings", host.Token);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal([second, first], (await DataAsync(response)).EnumerateArray().Select(l => l.GetProperty("id").GetString()));
    }

    [Fact]
    public async Task Only_its_host_changes_a_listing()
    {
        await using var factory = new ApiFactory(infrastructure);
        using var client = factory.CreateClient();
        var host = await AuthHelpers.RegisterAsync(client);
        var stranger = await AuthHelpers.RegisterAsync(client);
        var id = (await CreateAsync(client, host.Token)).GetProperty("id").GetString()!;

        using var update = await SendAsync(client, HttpMethod.Put, $"/api/host/listings/{id}", stranger.Token, Input(title: "Taken over"));
        using var status = await SendAsync(client, HttpMethod.Patch, $"/api/host/listings/{id}/status", stranger.Token, new { status = "unlisted" });
        using var theirs = await SendAsync(client, HttpMethod.Get, "/api/host/listings", stranger.Token);

        Assert.Equal(HttpStatusCode.NotFound, update.StatusCode);
        Assert.Equal("Listing not found", await ErrorAsync(update));
        Assert.Equal(HttpStatusCode.NotFound, status.StatusCode);
        Assert.Empty((await DataAsync(theirs)).EnumerateArray());
        var listing = await GetListingAsync(client, id);
        Assert.Equal("Sunny loft by the river", listing.GetProperty("title").GetString());
        Assert.Equal("listed", listing.GetProperty("status").GetString());
    }

    [Fact]
    public async Task A_listing_is_listed_or_unlisted_and_nothing_else()
    {
        await using var factory = new ApiFactory(infrastructure);
        using var client = factory.CreateClient();
        var host = await AuthHelpers.RegisterAsync(client);
        var id = (await CreateAsync(client, host.Token)).GetProperty("id").GetString()!;

        using var response = await SendAsync(client, HttpMethod.Patch, $"/api/host/listings/{id}/status", host.Token, new { status = "archived" });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("Status must be listed or unlisted", await ErrorAsync(response));
        Assert.Equal("listed", (await GetListingAsync(client, id)).GetProperty("status").GetString());
    }

    [Theory]
    [InlineData("cityId", "\"atlantis\"", "Pick a city")]
    [InlineData("category", "\"Castles\"", "Pick a category")]
    [InlineData("propertyType", "\"Castle\"", "Pick a property type")]
    [InlineData("baths", "1.25", "Baths go in steps of 0.5")]
    [InlineData("amenities", "[\"Helipad\"]", "Unknown amenity")]
    [InlineData("amenities", "[\"Wifi\",\"Wifi\"]", "Amenities must be unique")]
    [InlineData("photos", "[\"https://evil.example/x.jpg\"]", "Pick 1 to 20 photos")]
    [InlineData("photos", "[\"/api/photos/0123456789abcdef0123456789abcdef\",\"/api/photos/0123456789abcdef0123456789abcdef\"]", "Pick 1 to 20 photos")]
    [InlineData("photos", "[]", "Pick 1 to 20 photos")]
    [InlineData("photos", "[null]", "Pick 1 to 20 photos")]
    [InlineData("photoRooms", "[\"Attic\"]", "Pick a listed room for each photo")]
    [InlineData("photoRooms", "[\"Kitchen\",\"\"]", "Pick a listed room for each photo")]
    [InlineData("photoRooms", "[]", "Pick a listed room for each photo")]
    [InlineData("photoRooms", "[null]", "Pick a listed room for each photo")]
    [InlineData("photoRooms", "null", null)]
    [InlineData("amenities", "[null]", "Unknown amenity")]
    [InlineData("title", "\"   Hi      \"", "Titles need 5–80 characters")]
    [InlineData("description", "\"Far too short\"", "Descriptions need 20–1000 characters")]
    [InlineData("address", "\"Nope\"", "Addresses need 5–200 characters")]
    [InlineData("address", "null", null)]
    [InlineData("quietHoursFrom", "22", "Quiet hours need a start and an end")]
    [InlineData("checkInFrom", "24", null)]
    [InlineData("checkInUntil", "-1", null)]
    [InlineData("minNights", "0", null)]
    [InlineData("minNights", "31", null)]
    [InlineData("weeklyDiscount", "51", null)]
    [InlineData("monthlyDiscount", "-1", null)]
    [InlineData("pricePerNight", "5", null)]
    [InlineData("maxGuests", "17", null)]
    [InlineData("beds", "0", null)]
    public async Task A_listing_the_rules_refuse_is_a_400(string field, string json, string? error)
    {
        await using var factory = new ApiFactory(infrastructure);
        using var client = factory.CreateClient();
        var host = await AuthHelpers.RegisterAsync(client);
        var input = Input();
        input[field] = JsonSerializer.Deserialize<JsonElement>(json);

        using var response = await SendAsync(client, HttpMethod.Post, "/api/host/listings", host.Token, input);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        if (error is not null)
        {
            Assert.Equal(error, await ErrorAsync(response));
        }
    }

    [Theory]
    [InlineData("address", 201, "Addresses need 5–200 characters")]
    [InlineData("neighborhood", 501, "Neighborhood descriptions need at most 500 characters")]
    [InlineData("checkInInstructions", 1001, "Check-in instructions need at most 1000 characters")]
    public async Task Text_over_its_limit_is_a_400(string field, int length, string error)
    {
        await using var factory = new ApiFactory(infrastructure);
        using var client = factory.CreateClient();
        var host = await AuthHelpers.RegisterAsync(client);
        var input = Input();
        input[field] = new string('a', length);

        using var response = await SendAsync(client, HttpMethod.Post, "/api/host/listings", host.Token, input);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(error, await ErrorAsync(response));
    }

    [Fact]
    public async Task Uploaded_photos_and_gallery_photos_both_count()
    {
        await using var factory = new ApiFactory(infrastructure);
        using var client = factory.CreateClient();
        var host = await AuthHelpers.RegisterAsync(client);
        var input = Input();
        input["photos"] = new[] { "/api/photos/0123456789abcdef0123456789abcdef", GalleryPhoto };
        input["photoRooms"] = new[] { "", "" };

        var created = await CreateAsync(client, host.Token, input);

        Assert.Equal(2, created.GetProperty("photos").GetArrayLength());
    }

    [Fact]
    public async Task A_listing_takes_up_to_20_photos_each_in_a_room_or_none()
    {
        await using var factory = new ApiFactory(infrastructure);
        using var client = factory.CreateClient();
        var host = await AuthHelpers.RegisterAsync(client);
        string[] photos = [.. Enumerable.Range(1, 20).Select(i => $"https://images.unsplash.com/photo-{i}?w=1200&q=80")];
        string[] rooms = [.. Enumerable.Range(1, 20).Select(i => i % 2 == 0 ? "Kitchen" : "")];
        var input = Input();
        input["photos"] = photos;
        input["photoRooms"] = rooms;

        var id = (await CreateAsync(client, host.Token, input)).GetProperty("id").GetString()!;
        input["photos"] = photos.Append(GalleryPhoto).ToArray();
        input["photoRooms"] = rooms.Append("").ToArray();
        using var tooMany = await SendAsync(client, HttpMethod.Put, $"/api/host/listings/{id}", host.Token, input);

        Assert.Equal(rooms, (await GetListingAsync(client, id)).GetProperty("photoRooms").EnumerateArray().Select(room => room.GetString()));
        Assert.Equal(HttpStatusCode.BadRequest, tooMany.StatusCode);
        Assert.Equal("Pick 1 to 20 photos", await ErrorAsync(tooMany));
    }

    [Theory]
    [InlineData("GET", "/api/host/listings")]
    [InlineData("GET", "/api/host/listings/hl-x")]
    [InlineData("POST", "/api/host/listings")]
    [InlineData("PUT", "/api/host/listings/hl-x")]
    [InlineData("PATCH", "/api/host/listings/hl-x/status")]
    public async Task Hosting_needs_a_session(string method, string path)
    {
        await using var factory = new ApiFactory(infrastructure);
        using var client = factory.CreateClient();

        using var response = await SendAsync(client, new HttpMethod(method), path, token: null, method == "GET" ? null : Input());

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task A_first_listing_gives_its_host_a_profile()
    {
        await using var factory = new ApiFactory(infrastructure);
        using var client = factory.CreateClient();
        var host = await AuthHelpers.RegisterAsync(client, "Hana");
        using var before = await SendAsync(client, HttpMethod.Get, $"/api/hosts/{host.UserId}", token: null);

        await CreateAsync(client, host.Token);
        await CreateAsync(client, host.Token, Input(title: "Second loft by the river"));
        using var after = await SendAsync(client, HttpMethod.Get, $"/api/hosts/{host.UserId}", token: null);

        Assert.Equal(HttpStatusCode.NotFound, before.StatusCode);
        Assert.Equal(HttpStatusCode.OK, after.StatusCode);
        var profile = await DataAsync(after);
        Assert.Equal("Hana", profile.GetProperty("name").GetString());
        Assert.False(profile.GetProperty("isSuperhost").GetBoolean());
        Assert.Equal(100, profile.GetProperty("responseRate").GetInt32());
        Assert.Equal(DateTime.UtcNow.Year, profile.GetProperty("joinedYear").GetInt32());
        Assert.StartsWith("https://images.unsplash.com/", profile.GetProperty("avatar").GetString());
    }
}
