using System.Text.RegularExpressions;

namespace Airbnb.Modules.Reviews;

internal sealed record ReviewMention(string Topic, int Count);

// What guests mention most, as Airbnb's "Guests mention" chips: topics matched by whole words, each review counted once
// per topic, the most mentioned first (ties keep this list's order).
internal static class ReviewMentions
{
    private static readonly (string Topic, Regex Words)[] Topics =
    [
        ("Location", Words("location|located|neighbou?rhood|central|cent(?:er|re)")),
        ("Cleanliness", Words("clean|spotless|tidy")),
        ("Hospitality", Words("hosts?|welcoming|helpful|friendly|responsive|hospitality")),
        ("Comfort", Words("comfortable|comfy|cozy|cosy")),
        ("Getting around", Words("walks?|walking|walkable|metro|subway|transit|train|bus|tram|drives?")),
        ("Quiet", Words("quiet|peaceful|calm")),
        ("View", Words("views?")),
        ("Kitchen", Words("kitchen")),
        ("Value", Words("value|price|worth|affordable")),
        ("Wi-Fi", Words("wi-?fi|internet")),
    ];

    internal static IReadOnlyList<ReviewMention> Count(IEnumerable<string> bodies)
    {
        var texts = bodies.ToList();
        return Topics
            .Select(topic => new ReviewMention(topic.Topic, texts.Count(topic.Words.IsMatch)))
            .Where(mention => mention.Count > 0)
            .OrderByDescending(mention => mention.Count)
            .ToList();
    }

    private static Regex Words(string alternatives) =>
        new($@"\b(?:{alternatives})\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant, TimeSpan.FromMilliseconds(100));
}
