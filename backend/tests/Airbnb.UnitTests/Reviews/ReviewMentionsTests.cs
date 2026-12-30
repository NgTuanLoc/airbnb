using Airbnb.Modules.Reviews;

namespace Airbnb.UnitTests.Reviews;

public sealed class ReviewMentionsTests
{
    [Fact]
    public void Counts_the_reviews_that_mention_each_topic_the_most_mentioned_first()
    {
        var mentions = ReviewMentions.Count(
        [
            "Spotless, quiet, and the host was so helpful.",
            "Clean and very quiet at night.",
            "Quiet street, an easy walk to the metro.",
        ]);

        Assert.Equal(
        [
            new ReviewMention("Quiet", 3),
            new ReviewMention("Cleanliness", 2),
            new ReviewMention("Hospitality", 1),
            new ReviewMention("Getting around", 1),
        ], mentions);
    }

    [Fact]
    public void A_review_counts_once_per_topic_however_often_it_says_so() =>
        Assert.Equal([new ReviewMention("Cleanliness", 1)], ReviewMentions.Count(["Clean, clean, so clean."]));

    [Fact]
    public void Words_count_in_any_case_but_only_whole() =>
        Assert.Equal(
            [new ReviewMention("Wi-Fi", 2)],
            ReviewMentions.Count(["WIFI was fast.", "The wi-fi dropped once.", "Not unclean, and the room was viewless."]));

    [Fact]
    public void No_reviews_mention_nothing() => Assert.Empty(ReviewMentions.Count([]));
}
