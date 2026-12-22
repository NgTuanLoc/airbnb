using System.Globalization;
using System.Text.Json.Serialization;

namespace Airbnb.Modules.Bookings;

internal sealed record PriceLineItemDto(string Label, decimal Amount);

internal sealed record PriceBreakdownDto(IReadOnlyList<PriceLineItemDto> LineItems, decimal Total)
{
    // What the stay costs at today's fees.
    internal static PriceBreakdownDto Quote(decimal nightly, int nights)
    {
        var price = BookingPricing.Calculate(nightly, nights);
        return Of(nightly, nights, price.CleaningFee, price.ServiceFee, price.Total);
    }

    // The bill line by line, as the reservation card shows it.
    internal static PriceBreakdownDto Of(decimal nightly, int nights, decimal cleaningFee, decimal serviceFee, decimal total)
    {
        var unit = nights == 1 ? "night" : "nights";
        var price = nightly.ToString("0.##", CultureInfo.InvariantCulture);
        return new PriceBreakdownDto(
        [
            new PriceLineItemDto($"${price} x {nights} {unit}", nightly * nights),
            new PriceLineItemDto("Cleaning fee", cleaningFee),
            new PriceLineItemDto("Airbnb service fee", serviceFee),
        ], total);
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
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] DateTimeOffset? CancelledAt)
{
    // Priced as it was booked: the fees it was charged, whatever they are today.
    internal static BookingDto From(Booking booking) => new(
        booking.Id, booking.ListingId, booking.HostId, booking.GuestId, booking.GuestName, booking.GuestEmail,
        booking.CheckIn, booking.CheckOut, new GuestCountsDto(booking.Adults, booking.Children),
        PriceBreakdownDto.Of(booking.NightlyPrice, booking.Nights, booking.CleaningFee, booking.ServiceFee, booking.Total),
        booking.Status, booking.CreatedAt, booking.CancelledAt);
}

internal sealed record StayDto(DateOnly CheckIn, DateOnly CheckOut);
