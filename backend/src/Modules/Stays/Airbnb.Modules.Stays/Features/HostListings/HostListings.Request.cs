using System.ComponentModel.DataAnnotations;

namespace Airbnb.Modules.Stays.Listings;

internal static partial class HostListings
{
    // public for the validation generator; still invisible outside the assembly because the class is internal. The rules
    // the attributes can't say (trimmed lengths, the option lists, steps, photos) are the handler's.
    public sealed record Input(
        [property: Required] string? Title,
        [property: Required] string? Description,
        [property: Required] string? PropertyType,
        [property: Required] string? Category,
        [property: Required] string? CityId,
        [property: Range(1, 16)] int MaxGuests,
        [property: Range(0, 20)] int Bedrooms,
        [property: Range(1, 30)] int Beds,
        [property: Range(typeof(decimal), "0.5", "20")] decimal Baths,
        [property: Required] IReadOnlyList<string>? Amenities,
        [property: Required] IReadOnlyList<string>? Photos,
        [property: Required] IReadOnlyList<string>? PhotoRooms,
        [property: Range(10, 10_000)] int PricePerNight,
        [property: Required] string? Address,
        string? Neighborhood,
        [property: Range(0, 23)] int CheckInFrom,
        [property: Range(0, 23)] int? CheckInUntil,
        [property: Range(0, 23)] int CheckOutBy,
        bool SmokingAllowed,
        bool EventsAllowed,
        [property: Range(0, 23)] int? QuietHoursFrom,
        [property: Range(0, 23)] int? QuietHoursUntil,
        string? CheckInInstructions,
        [property: Range(1, 30)] int MinNights,
        [property: Range(0, 50)] int WeeklyDiscount,
        [property: Range(0, 50)] int MonthlyDiscount);

    public sealed record StatusChange([property: Required] string? Status);
}
