namespace Airbnb.Modules.Stays.Contracts;

// What booking a listing needs to know: who hosts it, its nightly price, how many guests it takes, its title (for the
// booking events' emails), and whether it takes bookings at all.
public sealed record ListingBookingInfo(string HostId, decimal PricePerNight, int MaxGuests, string Title, bool IsListed);
