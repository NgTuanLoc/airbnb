namespace Airbnb.Modules.Bookings;

// What the operator console's income page reads: bookings confirmed now, counted on the day they were made.
internal sealed record IncomeReportDto(IncomeTotalsDto Totals, IReadOnlyList<IncomeBucketDto> Series, IReadOnlyList<TopListingDto> TopListings);

internal sealed record IncomeTotalsDto(decimal GrossBookings, decimal ServiceFees, int ConfirmedBookings, int Nights, int CancelledBookings);

// One day, week (from Monday) or month (from the 1st) in the report's time zone.
internal sealed record IncomeBucketDto(DateOnly Start, decimal GrossBookings, decimal ServiceFees, int ConfirmedBookings);

internal sealed record TopListingDto(string ListingId, string Title, decimal GrossBookings, int ConfirmedBookings, int Nights);

// A confirmed booking, as much of it as the report needs.
internal sealed record IncomeRow(string ListingId, string ListingTitle, DateTimeOffset CreatedAt, decimal Total, decimal ServiceFee, int Nights);
