using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Airbnb.SharedKernel;

// The operator console's key (admin/): its backend sends X-Admin-Key with every read under /api/admin. Without a
// configured key those endpoints don't exist (404); a wrong or missing key is a 401. Both answer as envelopes.
public static class AdminKey
{
    public const string Header = "X-Admin-Key";
    public const string Setting = "Admin:Key";

    public static RouteGroupBuilder RequireAdminKey(this RouteGroupBuilder group) =>
        group.AddEndpointFilter(async (context, next) =>
        {
            var expected = context.HttpContext.RequestServices.GetRequiredService<IConfiguration>()[Setting];
            if (string.IsNullOrEmpty(expected))
            {
                return TypedResults.NotFound(ApiResponse.Fail("Not Found"));
            }
            var key = context.HttpContext.Request.Headers[Header].ToString();
            return CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(expected), Encoding.UTF8.GetBytes(key))
                ? await next(context)
                : TypedResults.Json(ApiResponse.Fail("Send the admin key"), statusCode: StatusCodes.Status401Unauthorized);
        });
}
