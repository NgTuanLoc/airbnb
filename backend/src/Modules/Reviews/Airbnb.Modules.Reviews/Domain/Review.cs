namespace Airbnb.Modules.Reviews;

internal sealed class Review
{
    public required string Id { get; init; }

    // "stay", "experience" or, only in the seeds, "service", as on the wire; ReviewSubmitted carries it as
    // Reviews.Contracts.ReviewSubjectType.
    public required string SubjectType { get; init; }

    public required string SubjectId { get; init; }

    public required string AuthorName { get; init; }

    public required string AuthorAvatar { get; init; }

    public int Rating { get; init; }

    public required string Body { get; init; }

    public DateTimeOffset CreatedAt { get; init; }

    // The stay it reviews and its guest: null in the seeds, written before reviews came from bookings.
    public string? BookingId { get; init; }

    public string? AuthorId { get; init; }

    // Airbnb's six categories, 1–5, which only stays rate.
    public int? Cleanliness { get; init; }

    public int? Accuracy { get; init; }

    public int? CheckIn { get; init; }

    public int? Communication { get; init; }

    public int? Location { get; init; }

    public int? Value { get; init; }
}
