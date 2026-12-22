namespace Airbnb.Modules.Stays.Listings;

internal sealed class Listing
{
    public required string Id { get; init; }

    public required string Title { get; set; }

    public required Location Location { get; set; }

    public required List<string> Photos { get; set; }

    public decimal PricePerNight { get; set; }

    public decimal Rating { get; init; }

    public int ReviewCount { get; init; }

    public bool IsGuestFavorite { get; init; }

    public required string HostId { get; init; }

    public required string Category { get; set; }

    public required string Description { get; set; }

    public required string PropertyType { get; set; }

    public int MaxGuests { get; set; }

    public int Bedrooms { get; set; }

    public int Beds { get; set; }

    public decimal Baths { get; set; }

    public required List<string> Amenities { get; set; }

    // Position in the frontend mock array, so lists come back in the same order (IDs like "l10" don't sort naturally).
    public int SortOrder { get; init; }

    // A host can unlist their listing: it leaves the search and takes no bookings, but its page stays.
    public bool IsListed { get; set; } = true;

    // Host listings only: the city the host picked (HostListingOptions.Cities).
    public string? CityId { get; set; }
}

internal sealed class Location
{
    public required string City { get; init; }

    public required string Country { get; init; }

    public double Lat { get; init; }

    public double Lng { get; init; }
}
