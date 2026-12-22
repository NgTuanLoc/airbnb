using System.Linq.Expressions;
using System.Text.Json.Serialization;

namespace Airbnb.Modules.Stays.Listings;

// Wire shape of the frontend's Listing type.
internal sealed record ListingDto(
    string Id,
    string Title,
    LocationDto Location,
    IReadOnlyList<string> Photos,
    decimal PricePerNight,
    decimal Rating,
    int ReviewCount,
    bool IsGuestFavorite,
    string HostId,
    string Category,
    string Description,
    string PropertyType,
    int MaxGuests,
    int Bedrooms,
    int Beds,
    decimal Baths,
    IReadOnlyList<string> Amenities,
    string Status,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? CityId)
{
    internal const string Listed = "listed";
    internal const string Unlisted = "unlisted";

    public static readonly Expression<Func<Listing, ListingDto>> Projection = l => new ListingDto(
        l.Id,
        l.Title,
        new LocationDto(l.Location.City, l.Location.Country, l.Location.Lat, l.Location.Lng),
        l.Photos,
        l.PricePerNight,
        Math.Round(l.Rating, 2),
        l.ReviewCount,
        l.IsGuestFavorite,
        l.HostId,
        l.Category,
        l.Description,
        l.PropertyType,
        l.MaxGuests,
        l.Bedrooms,
        l.Beds,
        l.Baths,
        l.Amenities,
        l.IsListed ? Listed : Unlisted,
        l.CityId);
}

internal sealed record LocationDto(string City, string Country, double Lat, double Lng);
