using System.Globalization;
using System.Text.Json.Serialization;
using Airbnb.Modules.Stays.Contracts;

namespace Airbnb.Modules.Bookings;

internal sealed record PriceLineItemDto(string Label, decimal Amount);

internal sealed record PriceBreakdownDto(IReadOnlyList<PriceLineItemDto> LineItems, decimal Total)
{
    // What the stay costs at today's fees and the listing's discounts.
    internal static PriceBreakdownDto Quote(ListingBookingInfo listing, int nights)
    {
        var price = BookingPricing.Calculate(listing.PricePerNight, nights, BookingPricing.DiscountPercent(listing, nights));
        return Of(listing.PricePerNight, nights, price.Discount, price.CleaningFee, price.ServiceFee, price.Total);
    }

    // The bill line by line, as the reservation card shows it; a discount is a negative line after the nights.
    internal static PriceBreakdownDto Of(decimal nightly, int nights, decimal discount, decimal cleaningFee, decimal serviceFee, decimal total)
    {
        var unit = nights == 1 ? "night" : "nights";
        var price = nightly.ToString("0.##", CultureInfo.InvariantCulture);
        List<PriceLineItemDto> lines = [new($"${price} x {nights} {unit}", nightly * nights)];
        if (discount > 0)
        {
            lines.Add(new(BookingPricing.DiscountLabel(nights), -discount));
        }
        lines.Add(new("Cleaning fee", cleaningFee));
        lines.Add(new("Airbnb service fee", serviceFee));
        return new PriceBreakdownDto(lines, total);
    }
}

internal sealed record GuestCountsDto(int Adults, int Children);

internal sealed record BookingDto(
    string Id,
    string ListingId,
    string HostId,
    string GuestId,
    string GuestName,
    string GuestEmail,
    DateOnly CheckIn,
    DateOnly CheckOut,
    GuestCountsDto Guests,
    PriceBreakdownDto PriceBreakdown,
    string Status,
    DateTimeOffset CreatedAt,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] DateTimeOffset? CancelledAt,
    // Where to go and how to get in: GET /bookings/{id} only, once confirmed (GetBooking).
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] ListingArrival? Arrival = null)
{
    // Priced as it was booked: the fees it was charged, whatever they are today.
    internal static BookingDto From(Booking booking) => new(
        booking.Id, booking.ListingId, booking.HostId, booking.GuestId, booking.GuestName, booking.GuestEmail,
        booking.CheckIn, booking.CheckOut, new GuestCountsDto(booking.Adults, booking.Children),
        PriceBreakdownDto.Of(booking.NightlyPrice, booking.Nights, booking.Discount, booking.CleaningFee, booking.ServiceFee, booking.Total),
        booking.Status, booking.CreatedAt, booking.CancelledAt);
}

internal sealed record StayDto(DateOnly CheckIn, DateOnly CheckOut);
