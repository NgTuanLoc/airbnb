namespace Airbnb.Modules.Stays.Listings;

internal sealed class Listing
{
    public required string Id { get; init; }

    public required string Title { get; set; }

    public required Location Location { get; set; }

    public required List<string> Photos { get; set; }

    // Beside Photos: the room each one shows (HostListingOptions.Rooms), "" for none.
    public List<string> PhotoRooms { get; set; } = [];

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

    // How the stay works, as the host says. Hours are whole hours of the day (0–23); an end before its start is the next
    // day. No check-in end means no limit. Pets and self check-in are amenities ("Pets allowed", "Self check-in").
    public int CheckInFrom { get; set; } = 15;

    public int? CheckInUntil { get; set; }

    public int CheckOutBy { get; set; } = 11;

    public bool SmokingAllowed { get; set; }

    public bool EventsAllowed { get; set; }

    // Both or neither.
    public int? QuietHoursFrom { get; set; }

    public int? QuietHoursUntil { get; set; }

    public int MinNights { get; set; } = 1;

    // Percents off the nights: weekly for 7 to 27 nights, monthly for 28 or more (BookingPricing).
    public int WeeklyDiscount { get; set; }

    public int MonthlyDiscount { get; set; }

    public string Neighborhood { get; set; } = "";

    // Private: the host's, and a confirmed booking's guest's (IListingLookup.FindArrivalAsync). Never on the public endpoints.
    public string Address { get; set; } = "";

    public string CheckInInstructions { get; set; } = "";
}

internal sealed class Location
{
    public required string City { get; init; }

    public required string Country { get; init; }

    public double Lat { get; init; }

    public double Lng { get; init; }
}
