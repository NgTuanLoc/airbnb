using System.Diagnostics.CodeAnalysis;
using System.Net;

namespace Airbnb.Admin;

// The SPA's reads, passed on with the key the upstream wants: the browser never holds one. GETs only; the operator's
// cookie stays here. An upstream that refuses the console's key or doesn't answer is a 502, never its 401, which the
// SPA would read as "signed out".
internal static class Forwarding
{
    public const string ApiClient = "api";
    public const string AuditClient = "audit";
    // Service discovery's names: https when the upstream has it, else http.
    [SuppressMessage("Sonar", "S1075", Justification = "A service-discovery name, resolved from configuration, not a location")]
    private const string ApiUrl = "https+http://api";
    [SuppressMessage("Sonar", "S1075", Justification = "A service-discovery name, resolved from configuration, not a location")]
    private const string AuditUrl = "https+http://audit";

    public static void AddForwarding(this WebApplicationBuilder builder)
    {
        builder.Services.AddHttpClient(ApiClient, client => client.BaseAddress = new Uri(ApiUrl));
        builder.Services.AddHttpClient(AuditClient, client => client.BaseAddress = new Uri(AuditUrl));
    }

    public static IEndpointRouteBuilder MapForwarding(this IEndpointRouteBuilder app)
    {
        var configuration = app.ServiceProvider.GetRequiredService<IConfiguration>();
        Upstream api = new(ApiClient, "The API", "X-Admin-Key", configuration["Admin:ApiKey"] ?? "");
        Upstream audit = new(AuditClient, "The audit service", "X-Service-Key", configuration["Admin:AuditKey"] ?? "");

        var reads = app.MapGroup("/api").RequireAuthorization().ExcludeFromDescription();
        reads.MapGet("/admin/{**path}", (string? path, HttpContext context, IHttpClientFactory clients) => IsSafe(path ?? "")
            ? ForwardAsync(context, clients, api, $"/api/admin/{path}")
            : Task.FromResult<IResult>(TypedResults.Problem(title: "That path leaves the admin endpoints.", statusCode: StatusCodes.Status400BadRequest)));
        reads.MapGet("/audit/entries", (HttpContext context, IHttpClientFactory clients) => ForwardAsync(context, clients, audit, "/entries"));
        reads.MapGet("/audit/entries/daily", (HttpContext context, IHttpClientFactory clients) => ForwardAsync(context, clients, audit, "/entries/daily"));
        return app;
    }

    // No "." or ".." segment, however it's spelled (escaped, or between escaped separators): the upstream URL would step
    // out of the admin endpoints.
    internal static bool IsSafe(string path) =>
        !Uri.UnescapeDataString(path).Replace('\\', '/').Split('/').Any(segment => segment is "." or "..");

    private static async Task<IResult> ForwardAsync(HttpContext context, IHttpClientFactory clients, Upstream upstream, string path)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, path + context.Request.QueryString);
        request.Headers.Add(upstream.KeyHeader, upstream.Key);
        HttpResponseMessage response;
        try
        {
            response = await clients.CreateClient(upstream.Client).SendAsync(request, context.RequestAborted);
        }
        catch (Exception exception) when (exception is HttpRequestException or TaskCanceledException && !context.RequestAborted.IsCancellationRequested)
        {
            return TypedResults.Problem(title: $"{upstream.Name} isn't answering.", statusCode: StatusCodes.Status502BadGateway);
        }

        using (response)
        {
            if (response.StatusCode == HttpStatusCode.Unauthorized)
            {
                return TypedResults.Problem(title: $"{upstream.Name} refused the console's key.", statusCode: StatusCodes.Status502BadGateway);
            }
            context.Response.StatusCode = (int)response.StatusCode;
            context.Response.ContentType = response.Content.Headers.ContentType?.ToString();
            await response.Content.CopyToAsync(context.Response.Body, context.RequestAborted);
            return Results.Empty;
        }
    }

    private sealed record Upstream(string Client, string Name, string KeyHeader, string Key);
}
