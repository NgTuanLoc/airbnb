using System.Net;
using Airbnb.Api.Tests.Infrastructure;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Airbnb.Api.Tests.Admin;

// GET /api/admin/accounts: every account, newest first. Each test reads only the accounts it registers.
public sealed class AdminAccountsTests(InfrastructureFixture infrastructure)
{
    private WebApplicationFactory<Program> Factory() => new ApiFactory(infrastructure).WithAdminKey();

    [Fact]
    public async Task Search_by_name_or_email_newest_first()
    {
        await using var factory = Factory();
        using var client = factory.CreateClient();
        var tag = Guid.NewGuid().ToString("N");
        var ada = await AuthHelpers.RegisterAsync(client, $"Ada {tag}");
        var bob = await AuthHelpers.RegisterAsync(client, $"Bob {tag}");

        var (byName, _) = await AdminRequests.PageAsync(client, $"/api/admin/accounts?search={tag}");
        var (byEmail, _) = await AdminRequests.PageAsync(client, $"/api/admin/accounts?search={ada.Email.ToUpperInvariant()}");

        Assert.Equal([bob.UserId, ada.UserId], byName.Ids());
        Assert.Equal([ada.UserId], byEmail.Ids());
    }

    [Fact]
    public async Task An_account_reads_with_its_sign_in_methods()
    {
        await using var factory = Factory();
        using var client = factory.CreateClient();
        var name = $"Ada {Guid.NewGuid():N}";
        var ada = await AuthHelpers.RegisterAsync(client, name);

        var (data, _) = await AdminRequests.PageAsync(client, $"/api/admin/accounts?ids={ada.UserId}");

        var account = Assert.Single(data.EnumerateArray());
        Assert.Equal((name, ada.Email), (account.GetProperty("name").GetString(), account.GetProperty("email").GetString()));
        Assert.InRange(account.GetProperty("joinedAt").GetDateTimeOffset(), DateTimeOffset.UtcNow.AddMinutes(-1), DateTimeOffset.UtcNow.AddMinutes(1));
        Assert.Equal(["password"], account.GetProperty("signInMethods").EnumerateArray().Select(method => method.GetString()));
    }

    [Fact]
    public async Task More_than_100_ids_is_400()
    {
        await using var factory = Factory();
        using var client = factory.CreateClient();
        var ids = string.Join(',', Enumerable.Range(1, 101).Select(i => $"usr_{i}"));

        using var response = await AdminRequests.GetAsync(client, $"/api/admin/accounts?ids={ids}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }
}
