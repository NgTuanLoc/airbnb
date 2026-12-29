using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Airbnb.Api.Tests.Infrastructure;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Airbnb.Api.Tests.Admin;

// GET /api/admin/listings: every room, listed or not, searched and filtered. Each test reads only its own host's rooms
// (or its own title), so the shared database's other listings don't matter.
public sealed class AdminListingsTests(InfrastructureFixture infrastructure)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private WebApplicationFactory<Program> Factory() => new ApiFactory(infrastructure).WithAdminKey();

    private static string NewTitle() => $"Admin room {Guid.NewGuid():N}";

    // A fresh host with one room in Lisbon.
    private static async Task<(string Token, string HostId, string Id, string Title)> HostRoomAsync(HttpClient client)
    {
        var (token, hostId, _) = await AuthHelpers.RegisterAsync(client, "Host");
        var title = NewTitle();
        var listing = await HostListingRequests.CreateAsync(client, token, HostListingRequests.Input(title));
        return (token, hostId, listing.GetProperty("id").GetString()!, title);
    }

    [Fact]
    public async Task Search_matches_title_or_city_in_any_case()
    {
        await using var factory = Factory();
        using var client = factory.CreateClient();
        var room = await HostRoomAsync(client);
        await HostListingRequests.CreateAsync(client, room.Token, HostListingRequests.Input(NewTitle()));

        var (byTitle, _) = await AdminRequests.PageAsync(client, $"/api/admin/listings?search={room.Title.ToUpperInvariant()}");
        var (_, byCity) = await AdminRequests.PageAsync(client, $"/api/admin/listings?search=LISBON&hostId={room.HostId}");

        Assert.Equal([room.Id], byTitle.Ids());
        Assert.Equal(2, byCity.GetProperty("total").GetInt32());
    }

    [Fact]
    public async Task A_search_takes_percent_and_underscore_literally()
    {
        await using var factory = Factory();
        using var client = factory.CreateClient();
        var room = await HostRoomAsync(client);

        var (_, percent) = await AdminRequests.PageAsync(client, $"/api/admin/listings?search=%25&hostId={room.HostId}");
        var (_, underscore) = await AdminRequests.PageAsync(client, $"/api/admin/listings?search=_&hostId={room.HostId}");

        Assert.Equal(0, percent.GetProperty("total").GetInt32());
        Assert.Equal(0, underscore.GetProperty("total").GetInt32());
    }

    [Fact]
    public async Task Status_and_host_filter_and_page()
    {
        await using var factory = Factory();
        using var client = factory.CreateClient();
        var room = await HostRoomAsync(client);
        await HostListingRequests.CreateAsync(client, room.Token, HostListingRequests.Input(NewTitle()));
        using (var unlist = await HostListingRequests.SendAsync(client, HttpMethod.Patch, $"/api/host/listings/{room.Id}/status", room.Token, new { status = "unlisted" }))
        {
            Assert.Equal(HttpStatusCode.OK, unlist.StatusCode);
        }

        var (unlisted, _) = await AdminRequests.PageAsync(client, $"/api/admin/listings?hostId={room.HostId}&status=unlisted");
        var (second, meta) = await AdminRequests.PageAsync(client, $"/api/admin/listings?hostId={room.HostId}&limit=1&page=2");

        Assert.Equal([room.Id], unlisted.Ids());
        Assert.Equal("unlisted", unlisted[0].GetProperty("status").GetString());
        Assert.Single(second.EnumerateArray());
        Assert.Equal((2, 2, 1), (meta.GetProperty("total").GetInt32(), meta.GetProperty("page").GetInt32(), meta.GetProperty("limit").GetInt32()));
    }

    [Fact]
    public async Task Ids_answer_in_catalog_order()
    {
        await using var factory = Factory();
        using var client = factory.CreateClient();

        var (data, _) = await AdminRequests.PageAsync(client, "/api/admin/listings?ids=l2,l1");

        Assert.Equal(["l1", "l2"], data.Ids());
    }

    [Fact]
    public async Task More_than_100_ids_or_an_unknown_status_is_400()
    {
        await using var factory = Factory();
        using var client = factory.CreateClient();
        var ids = string.Join(',', Enumerable.Range(1, 101).Select(i => $"x{i}"));

        using var tooMany = await AdminRequests.GetAsync(client, $"/api/admin/listings?ids={ids}");
        using var unknownStatus = await AdminRequests.GetAsync(client, "/api/admin/listings?status=archived");

        Assert.Equal(HttpStatusCode.BadRequest, tooMany.StatusCode);
        Assert.False((await tooMany.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("success").GetBoolean());
        Assert.Equal(HttpStatusCode.BadRequest, unknownStatus.StatusCode);
    }
}
