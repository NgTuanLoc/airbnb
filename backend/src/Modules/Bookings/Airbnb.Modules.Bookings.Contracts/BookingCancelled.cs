namespace Airbnb.Modules.Bookings.Contracts;

// Published on the "booking-events" exchange when a guest cancels.
public sealed record BookingCancelled(
    string BookingId,
    string ListingId,
    string ListingTitle,
    string GuestName,
    string GuestEmail,
    DateOnly CheckIn,
    DateOnly CheckOut,
    DateTimeOffset CancelledAt);
