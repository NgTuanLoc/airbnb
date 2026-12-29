using System.ComponentModel.DataAnnotations;

namespace Airbnb.SharedKernel;

// A comma-separated list of ids in a query string (`ids=a,b,c`), for the operator console to name many things in one
// read. At most Max: more is a 400.
[AttributeUsage(AttributeTargets.Property | AttributeTargets.Parameter)]
public sealed class IdListAttribute() : ValidationAttribute($"takes at most {Max} ids")
{
    public const int Max = 100;

    public static string[] Parse(string? ids) =>
        ids is null ? [] : [.. ids.Split(',', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries).Distinct()];

    public override bool IsValid(object? value) => Parse(value as string).Length <= Max;
}
