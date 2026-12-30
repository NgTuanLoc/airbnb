using System.Linq.Expressions;
using System.Text.Json.Serialization;

namespace Airbnb.Modules.Stays.Listings;

// Wire shape of the frontend's Listing type. The address and the check-in instructions are its host's: the public
// projection leaves them out (null, so not written).
internal sealed record ListingDto(
    string Id,
    string Title,
    LocationDto Location,
    IReadOnlyList<string> Photos,
    IReadOnlyList<string> PhotoRooms,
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
    int CheckInFrom,
    int? CheckInUntil,
    int CheckOutBy,
    bool SmokingAllowed,
    bool EventsAllowed,
    int? QuietHoursFrom,
    int? QuietHoursUntil,
    int MinNights,
    int WeeklyDiscount,
    int MonthlyDiscount,
    string Neighborhood,
    string Status,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? CityId,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? Address,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? CheckInInstructions)
{
    internal const string Listed = "listed";
    internal const string Unlisted = "unlisted";

    // What guests see.
    public static readonly Expression<Func<Listing, ListingDto>> Projection = Project(withPrivate: false);

    // What its host sees: the listing with its address and check-in instructions.
    public static readonly Expression<Func<Listing, ListingDto>> HostProjection = Project(withPrivate: true);

    private static Expression<Func<Listing, ListingDto>> Project(bool withPrivate) => l => new ListingDto(
        l.Id,
        l.Title,
        new LocationDto(l.Location.City, l.Location.Country, l.Location.Lat, l.Location.Lng),
        l.Photos,
        l.PhotoRooms,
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
        l.CheckInFrom,
        l.CheckInUntil,
        l.CheckOutBy,
        l.SmokingAllowed,
        l.EventsAllowed,
        l.QuietHoursFrom,
        l.QuietHoursUntil,
        l.MinNights,
        l.WeeklyDiscount,
        l.MonthlyDiscount,
        l.Neighborhood,
        l.IsListed ? Listed : Unlisted,
        l.CityId,
        withPrivate ? l.Address : null,
        withPrivate ? l.CheckInInstructions : null);
}

internal sealed record LocationDto(string City, string Country, double Lat, double Lng);
