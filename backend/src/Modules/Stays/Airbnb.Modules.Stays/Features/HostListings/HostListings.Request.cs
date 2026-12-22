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
        [property: Range(10, 10_000)] int PricePerNight);

    public sealed record StatusChange([property: Required] string? Status);
}
