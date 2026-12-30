using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;

namespace Airbnb.Api.Tests.Infrastructure;

// Host listings for tests: in Lisbon, at 120 a night for at most 4 guests by default, so no read test's filter (Aspen,
// Cape Town, 300–400 a night, 10 guests) matches one.
internal static class HostListingRequests
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    internal const string GalleryPhoto = "https://images.unsplash.com/photo-1501785888041-af3ef285b470?w=1200&q=80";

    internal static Dictionary<string, object?> Input(string title = "Sunny loft by the river", int pricePerNight = 120, int maxGuests = 4, string cityId = "lisbon") => new()
    {
        ["title"] = title,
        ["description"] = "A bright loft with river views, a short walk from the old town.",
        ["propertyType"] = "Entire apartment",
        ["category"] = "Countryside",
        ["cityId"] = cityId,
        ["maxGuests"] = maxGuests,
        ["bedrooms"] = 1,
        ["beds"] = 2,
        ["baths"] = 1.5m,
        ["amenities"] = new[] { "Wifi", "Kitchen" },
        ["photos"] = new[] { GalleryPhoto },
        ["photoRooms"] = new[] { "" },
        ["pricePerNight"] = pricePerNight,
        ["address"] = "Rua das Flores 12, Lisbon",
        ["neighborhood"] = "Chiado: cafés, bookshops and the tram up the hill.",
        ["checkInFrom"] = 15,
        ["checkInUntil"] = null,
        ["checkOutBy"] = 11,
        ["smokingAllowed"] = false,
        ["eventsAllowed"] = false,
        ["quietHoursFrom"] = null,
        ["quietHoursUntil"] = null,
        ["checkInInstructions"] = "",
        ["minNights"] = 1,
        ["weeklyDiscount"] = 0,
        ["monthlyDiscount"] = 0,
    };

    internal static async Task<HttpResponseMessage> SendAsync(HttpClient client, HttpMethod method, string path, string? token, object? body = null)
    {
        using var request = new HttpRequestMessage(method, path);
        if (body is not null)
        {
            request.Content = new StringContent(JsonSerializer.Serialize(body), Encoding.UTF8, "application/json");
        }
        if (token is not null)
        {
            request.Authorized(token);
        }
        return await client.SendAsync(request, Ct);
    }

    // Creates a listed host listing and returns it as the API answered.
    internal static async Task<JsonElement> CreateAsync(HttpClient client, string token, Dictionary<string, object?>? input = null)
    {
        using var response = await SendAsync(client, HttpMethod.Post, "/api/host/listings", token, input ?? Input());
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return await DataAsync(response);
    }

    internal static async Task<JsonElement> DataAsync(HttpResponseMessage response) =>
        (await response.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("data");

    internal static async Task<string> ErrorAsync(HttpResponseMessage response) =>
        (await response.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("error").GetString()!;
}
