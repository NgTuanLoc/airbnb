using System.Net;
using System.Text.Json;
using Airbnb.Api.Tests.Infrastructure;
using static Airbnb.Api.Tests.Infrastructure.HostListingRequests;

namespace Airbnb.Api.Tests.Wishlists;

public sealed class WishlistsTests(InfrastructureFixture infrastructure)
{
    private static async Task<JsonElement> CreateListAsync(HttpClient client, string token, string name = "Summer trip", string? listingId = null)
    {
        using var response = await SendAsync(client, HttpMethod.Post, "/api/wishlists", token, new { name, listingId });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return await DataAsync(response);
    }

    private static async Task<JsonElement> SaveAsync(HttpClient client, string token, string wishlistId, string listingId)
    {
        using var response = await SendAsync(client, HttpMethod.Post, $"/api/wishlists/{wishlistId}/listings", token, new { listingId });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await DataAsync(response);
    }

    private static async Task<JsonElement[]> MineAsync(HttpClient client, string token)
    {
        using var response = await SendAsync(client, HttpMethod.Get, "/api/wishlists", token);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return [.. (await DataAsync(response)).EnumerateArray()];
    }

    private static string?[] ListingIds(JsonElement wishlist) =>
        [.. wishlist.GetProperty("listingIds").EnumerateArray().Select(id => id.GetString())];

    [Fact]
    public async Task A_guest_saves_listings_to_a_list_once_each()
    {
        await using var factory = new ApiFactory(infrastructure);
        using var client = factory.CreateClient();
        var guest = await AuthHelpers.RegisterAsync(client);

        var created = await CreateListAsync(client, guest.Token, "  Summer trip  ");
        var id = created.GetProperty("id").GetString()!;
        await SaveAsync(client, guest.Token, id, "l3");
        await SaveAsync(client, guest.Token, id, "l3");
        var saved = await SaveAsync(client, guest.Token, id, "l5");
        using var read = await SendAsync(client, HttpMethod.Get, $"/api/wishlists/{id}", guest.Token);

        Assert.Equal("Summer trip", created.GetProperty("name").GetString());
        Assert.Empty(ListingIds(created));
        Assert.True(created.GetProperty("createdAt").GetDateTimeOffset() > DateTimeOffset.UtcNow.AddMinutes(-5));
        Assert.Equal(["l3", "l5"], ListingIds(saved));
        Assert.Equal(["l3", "l5"], ListingIds(await DataAsync(read)));
    }

    [Fact]
    public async Task Lists_come_newest_first_and_can_start_with_a_listing()
    {
        await using var factory = new ApiFactory(infrastructure);
        using var client = factory.CreateClient();
        var guest = await AuthHelpers.RegisterAsync(client);
        var first = await CreateListAsync(client, guest.Token, "Cabins");
        var second = await CreateListAsync(client, guest.Token, "Beaches", listingId: "l3");

        var mine = await MineAsync(client, guest.Token);

        Assert.Equal([second.GetProperty("id").GetString(), first.GetProperty("id").GetString()], mine.Select(w => w.GetProperty("id").GetString()));
        Assert.Equal(["l3"], ListingIds(second));
    }

    [Fact]
    public async Task Unsaving_takes_a_listing_out_of_every_list()
    {
        await using var factory = new ApiFactory(infrastructure);
        using var client = factory.CreateClient();
        var guest = await AuthHelpers.RegisterAsync(client);
        var cabins = (await CreateListAsync(client, guest.Token, "Cabins", listingId: "l3")).GetProperty("id").GetString()!;
        await SaveAsync(client, guest.Token, cabins, "l5");
        await CreateListAsync(client, guest.Token, "Beaches", listingId: "l3");

        using var response = await SendAsync(client, HttpMethod.Delete, "/api/wishlists/saved/l3", guest.Token);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        var mine = await MineAsync(client, guest.Token);
        Assert.Empty(ListingIds(mine[0]));
        Assert.Equal(["l5"], ListingIds(mine[1]));
    }

    [Fact]
    public async Task A_guest_never_sees_or_changes_another_guests_lists()
    {
        await using var factory = new ApiFactory(infrastructure);
        using var client = factory.CreateClient();
        var owner = await AuthHelpers.RegisterAsync(client);
        var other = await AuthHelpers.RegisterAsync(client);
        var id = (await CreateListAsync(client, owner.Token, listingId: "l3")).GetProperty("id").GetString()!;

        using var read = await SendAsync(client, HttpMethod.Get, $"/api/wishlists/{id}", other.Token);
        using var save = await SendAsync(client, HttpMethod.Post, $"/api/wishlists/{id}/listings", other.Token, new { listingId = "l5" });
        using var unsave = await SendAsync(client, HttpMethod.Delete, "/api/wishlists/saved/l3", other.Token);

        Assert.Equal(HttpStatusCode.NotFound, read.StatusCode);
        Assert.Equal("Wishlist not found", await ErrorAsync(read));
        Assert.Equal(HttpStatusCode.NotFound, save.StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, unsave.StatusCode);
        Assert.Empty(await MineAsync(client, other.Token));
        Assert.Equal(["l3"], ListingIds(Assert.Single(await MineAsync(client, owner.Token))));
    }

    [Fact]
    public async Task Only_listings_that_exist_are_saved_host_listings_included()
    {
        await using var factory = new ApiFactory(infrastructure);
        using var client = factory.CreateClient();
        var host = await AuthHelpers.RegisterAsync(client);
        var guest = await AuthHelpers.RegisterAsync(client);
        var hostListing = (await CreateAsync(client, host.Token)).GetProperty("id").GetString()!;
        var id = (await CreateListAsync(client, guest.Token)).GetProperty("id").GetString()!;

        using var create = await SendAsync(client, HttpMethod.Post, "/api/wishlists", guest.Token, new { name = "Nowhere", listingId = "l999" });
        using var save = await SendAsync(client, HttpMethod.Post, $"/api/wishlists/{id}/listings", guest.Token, new { listingId = "l999" });
        var saved = await SaveAsync(client, guest.Token, id, hostListing);

        Assert.Equal(HttpStatusCode.NotFound, create.StatusCode);
        Assert.Equal("Listing 'l999' was not found", await ErrorAsync(create));
        Assert.Equal(HttpStatusCode.NotFound, save.StatusCode);
        Assert.Equal("Listing 'l999' was not found", await ErrorAsync(save));
        Assert.Equal([hostListing], ListingIds(saved));
    }

    [Theory]
    [InlineData("", "Give your wishlist a name")]
    [InlineData("    ", "Give your wishlist a name")]
    [InlineData("A name far longer than any wishlist name ever needs", "Wishlist names can be at most 50 characters")]
    public async Task A_name_needs_1_to_50_characters(string name, string error)
    {
        await using var factory = new ApiFactory(infrastructure);
        using var client = factory.CreateClient();
        var guest = await AuthHelpers.RegisterAsync(client);

        using var response = await SendAsync(client, HttpMethod.Post, "/api/wishlists", guest.Token, new { name });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(error, await ErrorAsync(response));
    }

    [Theory]
    [InlineData("GET", "/api/wishlists")]
    [InlineData("POST", "/api/wishlists")]
    [InlineData("GET", "/api/wishlists/w1")]
    [InlineData("POST", "/api/wishlists/w1/listings")]
    [InlineData("DELETE", "/api/wishlists/saved/l3")]
    public async Task Wishlists_need_a_session(string method, string path)
    {
        await using var factory = new ApiFactory(infrastructure);
        using var client = factory.CreateClient();

        using var response = await SendAsync(client, new HttpMethod(method), path, token: null, method == "POST" ? new { name = "x", listingId = "l3" } : null);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }
}
