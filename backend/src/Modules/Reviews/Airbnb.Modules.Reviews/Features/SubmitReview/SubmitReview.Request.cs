using System.ComponentModel.DataAnnotations;

namespace Airbnb.Modules.Reviews;

internal static partial class SubmitReview
{
    // public for the validation generator; still invisible outside the assembly because the class is internal.
    // Strings are nullable so a missing field reaches validation and gets a field-level message; a missing rating is 0,
    // which Range refuses the same way. The booking decides what's reviewed, the session who wrote it.
    public sealed record Command(
        [property: Required, StringLength(50, MinimumLength = 1)] string? BookingId,
        [property: Range(1, 5)] int Rating,
        [property: Range(1, 5)] int Cleanliness,
        [property: Range(1, 5)] int Accuracy,
        [property: Range(1, 5)] int CheckIn,
        [property: Range(1, 5)] int Communication,
        [property: Range(1, 5)] int Location,
        [property: Range(1, 5)] int Value,
        [property: Required, StringLength(1000, MinimumLength = 1)] string? Body);
}
