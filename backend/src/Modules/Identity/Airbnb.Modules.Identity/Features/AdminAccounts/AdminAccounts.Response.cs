namespace Airbnb.Modules.Identity;

// An account as the operator console shows it. SignInMethods: "password" when it has one, then each connected
// provider ("google", "github", "sso-<connection>") in the order they were connected.
internal sealed record AdminAccountDto(string Id, string Name, string Email, DateTimeOffset JoinedAt, IReadOnlyList<string> SignInMethods);
