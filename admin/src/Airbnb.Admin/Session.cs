using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Airbnb.Admin;

public sealed record SignInRequest(string Password);

// Where the console's links to the site go.
public sealed record SessionDto(string SiteUrl);

// The operator's session: one password (the AppHost's admin-password parameter) for an HttpOnly cookie that lasts 8
// hours from the last request. Nothing else the console answers is open without it. The cookie carries the whole
// session, so signing out ends it in this browser; a copy taken before then works until it runs out.
internal static partial class Session
{
    public const string CookieName = "admin_session";
    public const string SignInPolicy = "sign-in";
    public const int TriesPerMinute = 10;
    private const string PasswordSetting = "Admin:Password";

    public static void AddSession(this WebApplicationBuilder builder)
    {
        if (string.IsNullOrEmpty(builder.Configuration[PasswordSetting]))
        {
            throw new InvalidOperationException($"Set {PasswordSetting}: the operator signs in with it.");
        }

        builder.Services.AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme).AddCookie(options =>
        {
            options.Cookie.Name = CookieName;
            options.Cookie.HttpOnly = true;
            options.Cookie.SameSite = SameSiteMode.Strict;
            options.Cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest;
            options.ExpireTimeSpan = TimeSpan.FromHours(8);
            options.SlidingExpiration = true;
            // The SPA reads a status, never follows a redirect to a sign-in page.
            options.Events.OnRedirectToLogin = context => Answer(context.Response, StatusCodes.Status401Unauthorized);
            options.Events.OnRedirectToAccessDenied = context => Answer(context.Response, StatusCodes.Status403Forbidden);
        });
        builder.Services.AddAuthorization();

        // Guessing the password takes a minute per ten tries from each address (the browser's, through the dev proxy).
        builder.Services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            options.AddPolicy(SignInPolicy, context => RateLimitPartition.GetFixedWindowLimiter(
                context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
                _ => new FixedWindowRateLimiterOptions { PermitLimit = TriesPerMinute, Window = TimeSpan.FromMinutes(1) }));
        });
    }

    public static IEndpointRouteBuilder MapSession(this IEndpointRouteBuilder app)
    {
        var configuration = app.ServiceProvider.GetRequiredService<IConfiguration>();
        // Hashes are compared, so the comparison takes the same time whatever the password's length.
        var passwordHash = Hash(configuration[PasswordSetting]!);
        var siteUrl = configuration["Admin:SiteUrl"] ?? "";
        var logger = app.ServiceProvider.GetRequiredService<ILoggerFactory>().CreateLogger(typeof(Session).FullName!);

        var session = app.MapGroup("/api/session");
        session.MapPost("", async Task<Results<NoContent, ProblemHttpResult>> (SignInRequest request, HttpContext context) =>
            {
                var address = context.Connection.RemoteIpAddress?.ToString();
                if (request.Password is null || !CryptographicOperations.FixedTimeEquals(Hash(request.Password), passwordHash))
                {
                    LogWrongPassword(logger, address);
                    return TypedResults.Problem(title: "That password isn't right.", statusCode: StatusCodes.Status401Unauthorized);
                }

                var operatorIdentity = new ClaimsIdentity([new Claim(ClaimTypes.Name, "operator")], CookieAuthenticationDefaults.AuthenticationScheme);
                await context.SignInAsync(new ClaimsPrincipal(operatorIdentity));
                LogSignedIn(logger, address);
                return TypedResults.NoContent();
            })
            .RequireRateLimiting(SignInPolicy)
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .Produces(StatusCodes.Status429TooManyRequests);
        session.MapGet("", () => TypedResults.Ok(new SessionDto(siteUrl)))
            .RequireAuthorization()
            .Produces(StatusCodes.Status401Unauthorized);
        session.MapDelete("", async (HttpContext context) =>
        {
            await context.SignOutAsync();
            return TypedResults.NoContent();
        });
        return app;
    }

    private static byte[] Hash(string password) => SHA256.HashData(Encoding.UTF8.GetBytes(password));

    private static Task Answer(HttpResponse response, int statusCode)
    {
        response.StatusCode = statusCode;
        return Task.CompletedTask;
    }

    [LoggerMessage(Level = LogLevel.Information, Message = "Operator signed in from {Address}")]
    private static partial void LogSignedIn(ILogger logger, string? address);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Wrong admin password from {Address}")]
    private static partial void LogWrongPassword(ILogger logger, string? address);
}
