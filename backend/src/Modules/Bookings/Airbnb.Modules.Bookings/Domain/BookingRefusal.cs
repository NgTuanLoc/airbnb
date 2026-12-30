using Airbnb.Modules.Stays.Contracts;

namespace Airbnb.Modules.Bookings;

// Why a listing can't take a stay, or null: the one copy of these rules for booking and the quote, so a quote never offers
// what booking would refuse.
internal static class BookingRefusal
{
    internal static string NotFound(string listingId) => $"Listing '{listingId}' was not found";

    internal static string? For(ListingBookingInfo listing, int guests, int nights) => listing switch
    {
        { IsListed: false } => "This place isn't taking bookings right now",
        _ when guests > listing.MaxGuests => $"This place allows at most {listing.MaxGuests} guests",
        _ when nights < listing.MinNights => $"This place has a {listing.MinNights}-night minimum",
        _ => null,
    };
}
