using Airbnb.Modules.Bookings.Data;
using Airbnb.Modules.Stays.Contracts;
using Airbnb.SharedKernel;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;

namespace Airbnb.Modules.Bookings;

// What a stay would cost and whether its nights are free, by the booking rules (dates, BookingRefusal, BookingPricing), so
// a quote never disagrees with a booking. Public and uncached: the reservation card and the assistant read it.
internal static partial class GetQuote
{
    internal sealed class Handler(BookingsDbContext db, IListingLookup listings, TimeProvider time)
    {
        public async Task<Results<Ok<ApiResponse<QuoteDto>>, BadRequest<ApiResponse<object>>, NotFound<ApiResponse<object>>>> HandleAsync(
            string listingId, string checkIn, string checkOut, int guests, CancellationToken cancellationToken)
        {
            if (BookingDates.Parse(checkIn, checkOut, BookingDates.Today(time), out var dateError) is not { } stay)
            {
                return TypedResults.BadRequest(ApiResponse.Fail(dateError!));
            }
            if (guests < 1)
            {
                return TypedResults.BadRequest(ApiResponse.Fail("At least 1 guest is required"));
            }
            if (await listings.FindForBookingAsync(listingId, cancellationToken) is not { } info)
            {
                return TypedResults.NotFound(ApiResponse.Fail(BookingRefusal.NotFound(listingId)));
            }
            if (BookingRefusal.For(info, guests) is { } refusal)
            {
                return TypedResults.BadRequest(ApiResponse.Fail(refusal));
            }

            // The nights the database's exclusion constraint would refuse: pending or confirmed stays overlapping
            // [CheckIn, CheckOut), so a check-out day can be the next guest's check-in day.
            var taken = await db.Bookings.AnyAsync(b => b.ListingId == listingId
                && (b.Status == BookingStatus.Pending || b.Status == BookingStatus.Confirmed)
                && b.CheckIn < stay.CheckOut && stay.CheckIn < b.CheckOut, cancellationToken);
            var nights = stay.CheckOut.DayNumber - stay.CheckIn.DayNumber;
            return TypedResults.Ok(ApiResponse.Ok(new QuoteDto(
                listingId, info.Title, stay.CheckIn, stay.CheckOut, nights, !taken, PriceBreakdownDto.Quote(info.PricePerNight, nights))));
        }
    }
}
