namespace Airbnb.Modules.Bookings;

internal static partial class GetQuote
{
    internal sealed record QuoteDto(
        string ListingId, string Title, DateOnly CheckIn, DateOnly CheckOut, int Nights, bool Available, PriceBreakdownDto PriceBreakdown);
}
