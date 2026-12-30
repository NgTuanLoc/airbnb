using Airbnb.Modules.Bookings;
using Airbnb.Modules.Stays.Contracts;

namespace Airbnb.UnitTests.Bookings;

public sealed class BookingPricingTests
{
    [Theory]
    [InlineData(100, 3, 300, 42, 417)]
    [InlineData(250, 1, 250, 35, 360)]
    [InlineData(95, 7, 665, 93, 833)]
    [InlineData(125, 1, 125, 18, 218)] // 17.5 rounds half away from zero, as Math.round does in JS
    [InlineData(220, 5, 1100, 154, 1329)]
    public void A_stay_is_priced_like_the_frontend(int nightly, int nights, int subtotal, int serviceFee, int total)
    {
        var price = BookingPricing.Calculate(nightly, nights, discountPercent: 0);

        Assert.Equal(subtotal, price.Subtotal);
        Assert.Equal(75, price.CleaningFee);
        Assert.Equal(serviceFee, price.ServiceFee);
        Assert.Equal(total, price.Total);
    }

    // The service fee is on the discounted nights.
    [Theory]
    [InlineData(100, 6, 0, 0, 84, 759)]
    [InlineData(100, 7, 10, 70, 88, 793)]
    [InlineData(100, 28, 20, 560, 314, 2629)]
    [InlineData(95, 7, 15, 100, 79, 719)] // 99.75 rounds to 100
    public void A_discount_comes_off_the_nights_before_the_service_fee(int nightly, int nights, int percent, int discount, int serviceFee, int total)
    {
        var price = BookingPricing.Calculate(nightly, nights, percent);

        Assert.Equal(discount, price.Discount);
        Assert.Equal(serviceFee, price.ServiceFee);
        Assert.Equal(total, price.Total);
    }

    [Theory]
    [InlineData(6, 0)]
    [InlineData(7, 10)]
    [InlineData(27, 10)]
    [InlineData(28, 20)]
    [InlineData(30, 20)]
    public void The_weekly_discount_covers_7_to_27_nights_and_the_monthly_one_28_or_more(int nights, int percent) =>
        Assert.Equal(percent, BookingPricing.DiscountPercent(Listing(weekly: 10, monthly: 20), nights));

    [Fact]
    public void A_monthly_stay_gets_only_the_monthly_discount()
    {
        Assert.Equal(0, BookingPricing.DiscountPercent(Listing(weekly: 10, monthly: 0), 28));
        Assert.Equal(10, BookingPricing.DiscountPercent(Listing(weekly: 10, monthly: 0), 27));
    }

    [Fact]
    public void A_discount_is_a_negative_line_after_the_nights()
    {
        var weekly = BookingDto.From(TestBookings.Confirmed(nightly: 100, nights: 7, discountPercent: 10)).PriceBreakdown;
        var monthly = BookingDto.From(TestBookings.Confirmed(nightly: 100, nights: 28, discountPercent: 20)).PriceBreakdown;

        Assert.Equal(
            [("$100 x 7 nights", 700m), ("Weekly stay discount", -70m), ("Cleaning fee", 75m), ("Airbnb service fee", 88m)],
            weekly.LineItems.Select(i => (i.Label, i.Amount)));
        Assert.Equal(793m, weekly.Total);
        Assert.Equal(("Monthly stay discount", -560m), (monthly.LineItems[1].Label, monthly.LineItems[1].Amount));
    }

    [Theory]
    [InlineData(3, 2, "This place has a 3-night minimum")]
    [InlineData(3, 3, null)]
    [InlineData(1, 1, null)]
    public void A_stay_shorter_than_the_minimum_is_refused(int minNights, int nights, string? refusal) =>
        Assert.Equal(refusal, BookingRefusal.For(Listing(minNights: minNights), guests: 2, nights));

    private static ListingBookingInfo Listing(int minNights = 1, int weekly = 0, int monthly = 0) =>
        new("h1", 100, 4, "Cozy cabin", IsListed: true, minNights, weekly, monthly);

    [Fact]
    public void The_line_item_labels_match_the_frontend()
    {
        var booking = TestBookings.Confirmed(nightly: 120, nights: 1);

        var labels = BookingDto.From(booking).PriceBreakdown.LineItems.Select(i => i.Label).ToArray();

        Assert.Equal(["$120 x 1 night", "Cleaning fee", "Airbnb service fee"], labels);
        Assert.Equal("$120 x 2 nights", BookingDto.From(TestBookings.Confirmed(nightly: 120, nights: 2)).PriceBreakdown.LineItems[0].Label);
    }
}

internal static class TestBookings
{
    internal static Booking Confirmed(decimal nightly, int nights, int discountPercent = 0)
    {
        var price = BookingPricing.Calculate(nightly, nights, discountPercent);
        var checkIn = new DateOnly(2031, 2, 1);
        return new Booking
        {
            Id = "bk_test",
            ListingId = "l13",
            HostId = "h1",
            GuestId = "usr_g",
            GuestName = "Ana",
            ListingTitle = "Cozy cabin",
            GuestEmail = "ana@example.com",
            CheckIn = checkIn,
            CheckOut = checkIn.AddDays(nights),
            Adults = 1,
            Children = 0,
            NightlyPrice = nightly,
            Nights = nights,
            Discount = price.Discount,
            CleaningFee = price.CleaningFee,
            ServiceFee = price.ServiceFee,
            Total = price.Total,
            Status = BookingStatus.Confirmed,
            CreatedAt = DateTimeOffset.UnixEpoch,
        };
    }
}
