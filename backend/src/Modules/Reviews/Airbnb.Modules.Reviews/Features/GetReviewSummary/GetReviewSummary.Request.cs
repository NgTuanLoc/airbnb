using System.ComponentModel.DataAnnotations;

namespace Airbnb.Modules.Reviews;

internal static partial class GetReviewSummary
{
    // public for the validation generator; SubjectId is nullable so a missing value gets a field-level message.
    public sealed record Query([property: Required, StringLength(50, MinimumLength = 1)] string? SubjectId);
}
