using System.Net;
using Airbnb.Api.Tests.Infrastructure;
using static Airbnb.Api.Tests.Infrastructure.HostListingRequests;

namespace Airbnb.Api.Tests.Stays;

// What Stays records for the audit trail: a host creating, changing, listing and unlisting their listing.
public sealed class ListingAuditTests(InfrastructureFixture infrastructure)
{
    [Fact]
    public async Task A_listings_changes_are_recorded_and_a_change_that_changes_nothing_is_not()
    {
        await using var factory = new ApiFactory(infrastructure);
        using var client = factory.CreateClient();
        await using var audit = await AuditListener.StartAsync(infrastructure);
        var host = await AuthHelpers.RegisterAsync(client);
        var id = (await CreateAsync(client, host.Token)).GetProperty("id").GetString()!;
        var update = Input(title: "Sunny loft by the Tagus", pricePerNight: 135);

        await ExpectOkAsync(client, HttpMethod.Put, $"/api/host/listings/{id}", host.Token, update);
        await ExpectOkAsync(client, HttpMethod.Put, $"/api/host/listings/{id}", host.Token, update);
        await ExpectOkAsync(client, HttpMethod.Patch, $"/api/host/listings/{id}/status", host.Token, new { status = "unlisted" });
        await ExpectOkAsync(client, HttpMethod.Patch, $"/api/host/listings/{id}/status", host.Token, new { status = "unlisted" });
        // Anything the repeated update or unlisting recorded would arrive before this.
        await ExpectOkAsync(client, HttpMethod.Patch, $"/api/host/listings/{id}/status", host.Token, new { status = "listed" });

        var events = await audit.ForAsync(id, 4);
        Assert.Equal(
        [
            "listing.created title=Sunny loft by the river",
            "listing.updated changed=pricePerNight,title",
            "listing.unlisted",
            "listing.listed",
        ], AuditListener.Describe(events));
        Assert.All(events, e => Assert.Equal((host.UserId, "listing"), (e.ActorId, e.SubjectType)));
    }

    private static async Task ExpectOkAsync(HttpClient client, HttpMethod method, string path, string token, object body)
    {
        using var response = await SendAsync(client, method, path, token, body);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }
}
