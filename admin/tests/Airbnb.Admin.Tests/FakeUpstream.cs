using System.Net;
using System.Net.Http.Headers;
using System.Text;

namespace Airbnb.Admin.Tests;

// An upstream service in a test: keeps what the console sent and answers with Respond (200 and "{}" until a test sets it).
// The URL is kept as sent: service discovery puts the request's own back (http://api/...) once it's answered.
public sealed class FakeUpstream : HttpMessageHandler
{
    public sealed record Sent(HttpMethod Method, Uri Uri, HttpRequestHeaders Headers);

    private readonly List<Sent> _requests = [];

    public Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> Respond { get; set; } =
        (_, _) => Task.FromResult(Json(HttpStatusCode.OK, "{}"));

    public IReadOnlyList<Sent> Requests
    {
        get
        {
            lock (_requests)
            {
                return [.. _requests];
            }
        }
    }

    public static HttpResponseMessage Json(HttpStatusCode status, string json) =>
        new(status) { Content = new StringContent(json, Encoding.UTF8, "application/json") };

    protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        lock (_requests)
        {
            _requests.Add(new(request.Method, request.RequestUri!, request.Headers));
        }
        return Respond(request, cancellationToken);
    }
}
