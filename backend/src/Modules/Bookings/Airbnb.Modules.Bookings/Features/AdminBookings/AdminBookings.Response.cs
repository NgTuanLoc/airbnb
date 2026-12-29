using System.Linq.Expressions;
using System.Text.Json.Serialization;

namespace Airbnb.Modules.Bookings;

// A booking as the operator console shows it: flat numbers and the room's title, unlike the site's BookingDto.
internal sealed record AdminBookingDto(
    string Id,
    string ListingId,
    string ListingTitle,
    string HostId,
    string GuestId,
    string GuestName,
    string GuestEmail,
    DateOnly CheckIn,
    DateOnly CheckOut,
    int Nights,
    int Adults,
    int Children,
    decimal NightlyPrice,
    decimal CleaningFee,
    decimal ServiceFee,
    decimal Total,
    string Status,
    DateTimeOffset CreatedAt,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] DateTimeOffset? CancelledAt)
{
    internal static readonly Expression<Func<Booking, AdminBookingDto>> Projection = b => new AdminBookingDto(
        b.Id, b.ListingId, b.ListingTitle, b.HostId, b.GuestId, b.GuestName, b.GuestEmail, b.CheckIn, b.CheckOut, b.Nights,
        b.Adults, b.Children, b.NightlyPrice, b.CleaningFee, b.ServiceFee, b.Total, b.Status, b.CreatedAt, b.CancelledAt);
}
