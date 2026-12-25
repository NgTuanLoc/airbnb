using Airbnb.SharedKernel;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Logging;

namespace Airbnb.Modules.Identity;

internal static partial class Login
{
    internal const string TooManyAttempts = "Too many failed attempts. Try again in a few minutes.";

    internal static void Map(IEndpointRouteBuilder api) =>
        api.MapPost("/auth/login", async Task<Results<Ok<ApiResponse<AuthSessionDto>>, JsonHttpResult<ApiResponse<object>>>> (
            Command command, HttpContext context, Handler handler, ILogger<Handler> logger, CancellationToken cancellationToken) =>
        {
            var (session, blocked) = await handler.HandleAsync(command, SessionStore.ClientIp(context), cancellationToken);
            if (blocked)
            {
                LogBlocked(logger);
                return TypedResults.Json(ApiResponse.Fail(TooManyAttempts), statusCode: StatusCodes.Status429TooManyRequests);
            }
            if (session is null)
            {
                LogFailed(logger);
                return TypedResults.Json(ApiResponse.Fail(InvalidCredentials), statusCode: StatusCodes.Status401Unauthorized);
            }
            return TypedResults.Ok(ApiResponse.Ok(session));
        });

    // Never the email: people type passwords into that field too. The log entry's trace finds the request.
    [LoggerMessage(Level = LogLevel.Information, Message = "A log-in failed: wrong email or password")]
    private static partial void LogFailed(ILogger logger);

    [LoggerMessage(Level = LogLevel.Warning, Message = "A log-in was blocked: too many failed attempts for its email")]
    private static partial void LogBlocked(ILogger logger);
}
