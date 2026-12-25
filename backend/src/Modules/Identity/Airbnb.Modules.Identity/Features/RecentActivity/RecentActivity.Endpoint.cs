using System.Net.Http.Json;
using System.Security.Claims;
using System.Text.Json.Serialization;
using Airbnb.SharedKernel;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Logging;

namespace Airbnb.Modules.Identity;

// Login & security's "Recent activity": the signed-in person's last 20 account events, from the audit service, which
// keeps the trail (services/audit). Mapped only when the API has the audit service's key.
internal static partial class RecentActivity
{
    internal const string ClientName = "audit";
    internal const string Unavailable = "Recent activity isn't available right now";

    internal sealed record EntryDto(
        string Action,
        DateTimeOffset OccurredAt,
        [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? Method,
        [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? Ip);

    internal sealed record ActivityDto(IReadOnlyList<EntryDto> Entries);

    // An entry as the audit service answers it: only what the page shows.
    private sealed record AuditEntry(string Action, DateTimeOffset OccurredAt, Dictionary<string, string> Details);

    internal static void Map(IEndpointRouteBuilder api, string serviceKey) =>
        api.MapGet("/auth/activity", async Task<Results<Ok<ApiResponse<ActivityDto>>, JsonHttpResult<ApiResponse<object>>>> (
            ClaimsPrincipal principal, IHttpClientFactory httpClients, ILogger<ActivityDto> logger, CancellationToken cancellationToken) =>
        {
            var userId = principal.FindFirstValue(ClaimTypes.NameIdentifier)!;
            try
            {
                using var request = new HttpRequestMessage(HttpMethod.Get, $"/entries?subjectType=user&subjectId={Uri.EscapeDataString(userId)}&limit=20");
                request.Headers.Add("X-Service-Key", serviceKey);
                using var response = await httpClients.CreateClient(ClientName).SendAsync(request, cancellationToken);
                response.EnsureSuccessStatusCode();
                var entries = await response.Content.ReadFromJsonAsync<List<AuditEntry>>(cancellationToken) ?? [];
                return TypedResults.Ok(ApiResponse.Ok(new ActivityDto(
                    [.. entries.Select(e => new EntryDto(e.Action, e.OccurredAt, e.Details.GetValueOrDefault("method"), e.Details.GetValueOrDefault("ip")))])));
            }
            // Any failure (a refused key, an outage, the resilience handler giving up): the page says it isn't available.
            catch (Exception exception) when (!cancellationToken.IsCancellationRequested)
            {
                LogUnavailable(logger, exception);
                return TypedResults.Json(ApiResponse.Fail(Unavailable), statusCode: StatusCodes.Status503ServiceUnavailable);
            }
        }).RequireAuthorization();

    [LoggerMessage(Level = LogLevel.Warning, Message = "Recent activity: the audit service didn't answer")]
    private static partial void LogUnavailable(ILogger logger, Exception exception);
}
