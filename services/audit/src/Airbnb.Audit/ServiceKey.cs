using System.Security.Cryptography;
using System.Text;

namespace Airbnb.Audit;

// Reading the trail takes Audit:ServiceKey in a header: the API (a guest's own activity) and operators (Scalar) have
// it. Without a configured key there is nothing to read (404).
internal static class ServiceKey
{
    public const string Header = "X-Service-Key";

    // Null when the key is right; otherwise the answer to send instead.
    public static IResult? Check(IConfiguration configuration, string? key)
    {
        var expected = configuration["Audit:ServiceKey"];
        if (string.IsNullOrEmpty(expected))
        {
            return TypedResults.NotFound();
        }
        return key is not null && CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(expected), Encoding.UTF8.GetBytes(key))
            ? null
            : TypedResults.Unauthorized();
    }
}
