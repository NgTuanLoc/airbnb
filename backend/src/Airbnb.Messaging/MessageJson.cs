using System.Text.Json;

namespace Airbnb.Messaging;

// The wire format other services read: camelCase System.Text.Json.
public static class MessageJson
{
    public static readonly JsonSerializerOptions Options = new(JsonSerializerDefaults.Web);
}
