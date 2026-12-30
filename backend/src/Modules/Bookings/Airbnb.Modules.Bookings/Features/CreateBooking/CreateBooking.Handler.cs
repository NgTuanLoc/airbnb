using System.Globalization;
using System.Security.Claims;
using Airbnb.Messaging;
using Airbnb.Modules.Bookings.Data;
using Airbnb.Modules.Bookings.Payments;
using Airbnb.Modules.Stays.Contracts;
using Airbnb.SharedKernel;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace Airbnb.Modules.Bookings;

internal static partial class CreateBooking
{
    internal const string Taken = "Those dates were just booked. Pick different dates.";

    internal const string InvalidCard = "Check your card details";

    // The payment service's decline reasons, as the guest reads them; anything else reads as a plain decline.
    private static (string Code, string Message) Decline(string? reason) => reason switch
    {
        "insufficient_funds" => ("insufficient_funds", "Your card has insufficient funds"),
        _ => ("card_declined", "Your card was declined"),
    };

    // A saga without a shared transaction: the booking is saved pending (holding the nights), then charged; the outcome
    // confirms it (with its BookingConfirmed event, through the outbox), declines it, or leaves it pending while the
    // provider processes it or the payment service doesn't answer. Then the payment service's event settles it, or
    // the PaymentReconciler as a backup.
    internal sealed class Handler(
        BookingsDbContext db, IListingLookup listings, PaymentsClient payments, TimeProvider time)
    {
        private const int MaxInsertAttempts = 3;

        // Npgsql's default strategy wraps transient errors (InvalidOperationException > DbUpdateException > PostgresException).
        private static PostgresException? Postgres(Exception exception)
        {
            for (var e = exception; e is not null; e = e.InnerException)
            {
                if (e is PostgresException postgres)
                {
                    return postgres;
                }
            }
            return null;
        }

        // Only the exclusion constraint proves the nights are taken.
        private static bool IsOverlap(Exception exception) =>
            Postgres(exception) is { SqlState: PostgresErrorCodes.ExclusionViolation, ConstraintName: BookingsDbContext.NoOverlapConstraint };

        // A deadlock only says two racing inserts collided; with chained ranges the nights may still be free, so retry.
        private static bool IsDeadlock(Exception exception) =>
            Postgres(exception) is { SqlState: PostgresErrorCodes.DeadlockDetected };

        public async Task<Results<Created<ApiResponse<BookingDto>>, Accepted<ApiResponse<BookingDto>>, BadRequest<ApiResponse<object>>, NotFound<ApiResponse<object>>, Conflict<ApiResponse<object>>, JsonHttpResult<ApiResponse<object>>>> HandleAsync(
            Command command, ClaimsPrincipal user, CancellationToken cancellationToken)
        {
            var dates = BookingDates.Parse(command.CheckIn!, command.CheckOut!, BookingDates.Today(time), out var dateError);
            if (dates is not { } stay)
            {
                return TypedResults.BadRequest(ApiResponse.Fail(dateError!));
            }

            if (await listings.FindForBookingAsync(command.ListingId!, cancellationToken) is not { } info)
            {
                return TypedResults.NotFound(ApiResponse.Fail(BookingRefusal.NotFound(command.ListingId!)));
            }
            var nights = stay.CheckOut.DayNumber - stay.CheckIn.DayNumber;
            if (BookingRefusal.For(info, command.Adults + command.Children, nights) is { } refusal)
            {
                return TypedResults.BadRequest(ApiResponse.Fail(refusal));
            }
            var guestId = user.FindFirstValue(ClaimTypes.NameIdentifier)!;
            if (info.HostId == guestId)
            {
                return TypedResults.BadRequest(ApiResponse.Fail("You can't book your own listing"));
            }
            if (command.Card is not { } card)
            {
                return TypedResults.BadRequest(ApiResponse.Fail(InvalidCard, "invalid_card"));
            }

            var price = BookingPricing.Calculate(info.PricePerNight, nights, BookingPricing.DiscountPercent(info, nights));
            var booking = new Booking
            {
                Id = "bk_" + Guid.CreateVersion7().ToString("N"),
                ListingId = command.ListingId!,
                HostId = info.HostId,
                GuestId = guestId,
                GuestName = user.FindFirstValue(ClaimTypes.Name)!,
                GuestEmail = user.FindFirstValue(ClaimTypes.Email)!,
                ListingTitle = info.Title,
                CheckIn = stay.CheckIn,
                CheckOut = stay.CheckOut,
                Adults = command.Adults,
                Children = command.Children,
                NightlyPrice = info.PricePerNight,
                Nights = nights,
                Discount = price.Discount,
                CleaningFee = price.CleaningFee,
                ServiceFee = price.ServiceFee,
                Total = price.Total,
                Status = BookingStatus.Pending,
                CreatedAt = time.GetUtcNow(),
            };
            db.Bookings.Add(booking);
            db.Audit("booking.requested", guestId, "booking", booking.Id, new Dictionary<string, string>
            {
                ["listingId"] = booking.ListingId,
                ["checkIn"] = booking.CheckIn.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                ["checkOut"] = booking.CheckOut.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                ["guests"] = (booking.Adults + booking.Children).ToString(CultureInfo.InvariantCulture),
                ["total"] = booking.Total.ToString("0.00", CultureInfo.InvariantCulture),
            });
            if (!await TrySaveAsync(cancellationToken))
            {
                return TypedResults.Conflict(ApiResponse.Fail(Taken));
            }

            var charge = await payments.ChargeAsync(booking.Id, booking.Total, card, cancellationToken);
            switch (charge.Status)
            {
                case ChargeStatus.Succeeded:
                    await PaymentOutcomes.ConfirmAsync(db, booking, time, cancellationToken);
                    break;
                case ChargeStatus.Declined:
                    await PaymentOutcomes.DeclineAsync(db, booking, cancellationToken);
                    break;
                case ChargeStatus.InvalidCard:
                    // Nothing was charged and nothing is worth keeping: the guest fixes a typo and books again.
                    await ReleaseAsync(booking, "invalid_card", cancellationToken);
                    return TypedResults.BadRequest(ApiResponse.Fail(InvalidCard, "invalid_card"));
                case ChargeStatus.Unavailable:
                    // Refused before any charge: free the nights rather than hold them for a reconciler that can't settle them.
                    await ReleaseAsync(booking, "payments_unavailable", cancellationToken);
                    return TypedResults.Json(ApiResponse.Fail("Payments are unavailable right now. Try again later."),
                        statusCode: StatusCodes.Status503ServiceUnavailable);
            }

            // Answered by the booking as it now is: the reconciler may have settled it first.
            var dto = ApiResponse.Ok(BookingDto.From(booking));
            if (booking.Status == BookingStatus.Declined)
            {
                var (code, message) = Decline(charge.DeclineReason);
                return TypedResults.Json(ApiResponse.Fail(message, code), statusCode: StatusCodes.Status402PaymentRequired);
            }
            return booking.Status == BookingStatus.Confirmed
                ? TypedResults.Created($"/api/bookings/{booking.Id}", dto)
                : TypedResults.Accepted($"/api/bookings/{booking.Id}", dto);
        }

        // Saves the pending booking, holding its nights. False when they're taken: the database refuses overlapping
        // pending or confirmed stays, however many guests book at once (spec §1), before anyone is charged. A deadlock
        // that survives every retry is reported the same way.
        private async Task<bool> TrySaveAsync(CancellationToken cancellationToken)
        {
            for (var attempt = 1; attempt <= MaxInsertAttempts; attempt++)
            {
                try
                {
                    // A failed statement rolls back and leaves the entity Added, so saving again re-inserts it.
                    await db.SaveChangesAsync(cancellationToken);
                    return true;
                }
                catch (Exception exception) when (IsDeadlock(exception) && attempt < MaxInsertAttempts)
                {
                    // Retry: the other insert has finished or been rolled back by now.
                }
                catch (Exception exception) when (IsOverlap(exception) || IsDeadlock(exception))
                {
                    return false;
                }
            }
            return false;
        }

        // Frees the nights of a booking nothing was charged for, recording why, unless something settled it meanwhile:
        // Status is the concurrency token, so only a still-pending booking is deleted.
        private async Task ReleaseAsync(Booking booking, string reason, CancellationToken cancellationToken)
        {
            db.Bookings.Remove(booking);
            db.Audit("booking.released", null, "booking", booking.Id, new Dictionary<string, string> { ["reason"] = reason });
            try
            {
                await db.SaveChangesAsync(cancellationToken);
            }
            catch (DbUpdateConcurrencyException)
            {
                // Settled meanwhile (the reconciler): the booking stays as it is.
            }
        }
    }
}
