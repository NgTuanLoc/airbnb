namespace Airbnb.Modules.Bookings;

internal static partial class AdminStays
{
    private const int MaxNights = 92;

    // public for the validation generator; still invisible outside the assembly because the class is internal.
    public sealed record Query(DateOnly From, DateOnly To);

    // Why the range is refused, or null.
    private static string? Refusal(Query query)
    {
        if (query.From >= query.To)
        {
            return "from must be before to";
        }
        return query.To.DayNumber - query.From.DayNumber > MaxNights ? $"The range is at most {MaxNights} nights" : null;
    }
}

// A confirmed stay: the room, and the nights from check-in to the night before check-out.
internal sealed record AdminStayDto(string ListingId, DateOnly CheckIn, DateOnly CheckOut);
