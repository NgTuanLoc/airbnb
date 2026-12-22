namespace Airbnb.Modules.Hosts.Contracts;

// Gives a user who starts hosting a host profile, so their listings' pages can name them. Calling it again keeps the first.
public interface IHostProfiles
{
    Task EnsureAsync(string userId, string name, CancellationToken cancellationToken);
}
