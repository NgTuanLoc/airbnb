namespace Airbnb.Modules.Reviews;

internal static partial class GetReviewSummary
{
    // What the listing page shows above the review cards: the stars bar chart (5 down to 1), the category averages (null
    // for subjects that aren't stays) and what guests mention most.
    internal sealed record ReviewSummaryDto(
        int Count, decimal Average, IReadOnlyList<StarCount> Distribution, CategoryAverages? Categories, IReadOnlyList<ReviewMention> Mentions);

    internal sealed record StarCount(int Stars, int Count);

    internal sealed record CategoryAverages(
        decimal Cleanliness, decimal Accuracy, decimal CheckIn, decimal Communication, decimal Location, decimal Value);
}
