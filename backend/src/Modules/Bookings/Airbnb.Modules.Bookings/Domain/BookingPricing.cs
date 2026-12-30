using Airbnb.Modules.Stays.Contracts;

namespace Airbnb.Modules.Bookings;

internal static class BookingPricing
{
    internal const decimal CleaningFee = 75m;
    internal const decimal ServiceFeeRate = 0.14m;
    private const int WeeklyStay = 7;
    private const int MonthlyStay = 28;

    // The listing's discount for a stay that long, in percent: weekly for 7 to 27 nights, monthly for 28 or more.
    internal static int DiscountPercent(ListingBookingInfo listing, int nights) => nights switch
    {
        >= MonthlyStay => listing.MonthlyDiscount,
        >= WeeklyStay => listing.WeeklyDiscount,
        _ => 0,
    };

    // The discount comes off the nights before the service fee.
    internal static (decimal Subtotal, decimal Discount, decimal CleaningFee, decimal ServiceFee, decimal Total) Calculate(
        decimal nightly, int nights, int discountPercent)
    {
        var subtotal = nightly * nights;
        var discount = Math.Round(subtotal * discountPercent / 100m, MidpointRounding.AwayFromZero);
        var serviceFee = Math.Round((subtotal - discount) * ServiceFeeRate, MidpointRounding.AwayFromZero);
        return (subtotal, discount, CleaningFee, serviceFee, subtotal - discount + CleaningFee + serviceFee);
    }

    // A discount's line, named from the nights it was given for.
    internal static string DiscountLabel(int nights) => nights >= MonthlyStay ? "Monthly stay discount" : "Weekly stay discount";
}
