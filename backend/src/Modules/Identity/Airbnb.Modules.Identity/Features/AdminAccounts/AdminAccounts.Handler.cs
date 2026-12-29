using Airbnb.Modules.Identity.Data;
using Airbnb.SharedKernel;
using Microsoft.EntityFrameworkCore;

namespace Airbnb.Modules.Identity;

// The operator console's accounts, newest first.
internal static partial class AdminAccounts
{
    internal static async Task<ApiResponse<IReadOnlyList<AdminAccountDto>>> ListAsync(IdentityDbContext db, Query query, CancellationToken cancellationToken)
    {
        var page = await Filter(db.Users.AsNoTracking(), query)
            .OrderByDescending(u => u.CreatedAt)
            .ThenByDescending(u => u.Id)
            .Select(u => new
            {
                u.Id,
                u.Name,
                u.Email,
                u.CreatedAt,
                HasPassword = u.PasswordHash != null,
                Providers = db.ExternalLogins.Where(l => l.UserId == u.Id).OrderBy(l => l.CreatedAt).Select(l => l.Provider).ToList(),
            })
            .ToPageAsync(query.Page, query.Limit, cancellationToken);
        return ApiResponse.Ok<IReadOnlyList<AdminAccountDto>>(
            [.. page.Data!.Select(u => new AdminAccountDto(u.Id, u.Name, u.Email, u.CreatedAt,
                [.. u.HasPassword ? [AccountAudit.Password] : Array.Empty<string>(), .. u.Providers]))],
            page.Meta);
    }

    private static IQueryable<User> Filter(IQueryable<User> users, Query query)
    {
        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = query.Search.Trim().ToLowerInvariant();
#pragma warning disable CA1862 // EF translates ToLower() to SQL lower() and Contains to a literal match (% and _ aren't wildcards); a StringComparison has no SQL translation.
            users = users.Where(u => u.Name.ToLower().Contains(term) || u.Email.ToLower().Contains(term));
#pragma warning restore CA1862
        }

        var ids = IdListAttribute.Parse(query.Ids);
        if (ids.Length > 0)
        {
            users = users.Where(u => ids.Contains(u.Id));
        }

        return users;
    }
}
