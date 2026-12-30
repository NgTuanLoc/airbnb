namespace Airbnb.Modules.Stays.Contracts;

// What booking a listing needs to know: who hosts it, its nightly price, how many guests it takes, its title (for the
// booking events' emails), whether it takes bookings at all, its shortest stay and its discounts (percents: weekly for 7
// to 27 nights, monthly for 28 or more).
public sealed record ListingBookingInfo(
    string HostId, decimal PricePerNight, int MaxGuests, string Title, bool IsListed, int MinNights, int WeeklyDiscount, int MonthlyDiscount);

// The private part of a listing: its address and check-in instructions (either may be empty).
public sealed record ListingArrival(string Address, string CheckInInstructions);
