using System.Diagnostics;
using System.Runtime.CompilerServices;
using System.Text;
using System.Text.Json;

namespace Airbnb.Assistant.Ask;

// `claude -p` on this machine, signed in to the developer's own Claude Code subscription: Haiku, none of Claude Code's
// tools, settings, MCP servers or skills, and no saved session, run from the temp folder so no project's CLAUDE.md
// joins in. It streams JSON lines; the text deltas are the answer.
public static class ClaudeCodeCli
{
    // Variables that would make the CLI bill an API key, or think it runs inside another Claude Code session.
    private static readonly string[] Unset = ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "CLAUDECODE", "CLAUDE_CODE_ENTRYPOINT"];

    public static async IAsyncEnumerable<string> RunAsync(string systemPrompt, string prompt, [EnumeratorCancellation] CancellationToken cancellationToken)
    {
        var systemPromptFile = Path.GetTempFileName();
        try
        {
            await File.WriteAllTextAsync(systemPromptFile, systemPrompt, cancellationToken);
            var start = new ProcessStartInfo("claude")
            {
                RedirectStandardInput = true,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                StandardInputEncoding = new UTF8Encoding(false),
                StandardOutputEncoding = Encoding.UTF8,
                WorkingDirectory = Path.GetTempPath(),
            };
            string[] arguments =
            [
                "-p", "--output-format", "stream-json", "--verbose", "--include-partial-messages", "--model", "haiku",
                "--tools", "", "--setting-sources", "", "--strict-mcp-config", "--disable-slash-commands",
                "--no-session-persistence", "--system-prompt-file", systemPromptFile,
            ];
            foreach (var argument in arguments)
            {
                start.ArgumentList.Add(argument);
            }
            foreach (var name in Unset)
            {
                start.Environment.Remove(name);
            }

            using var process = Process.Start(start) ?? throw new InvalidOperationException("claude didn't start");
            await using var kill = cancellationToken.Register(() => process.Kill(entireProcessTree: true));
            var errors = process.StandardError.ReadToEndAsync(cancellationToken);
            await process.StandardInput.WriteAsync(prompt);
            process.StandardInput.Close();
            while (await process.StandardOutput.ReadLineAsync(cancellationToken) is { } line)
            {
                if (TextOf(line) is { } text)
                {
                    yield return text;
                }
            }
            await process.WaitForExitAsync(cancellationToken);
            if (process.ExitCode != 0)
            {
                throw new InvalidOperationException($"claude -p exited with {process.ExitCode}: {await errors}");
            }
        }
        finally
        {
            File.Delete(systemPromptFile);
        }
    }

    // A streamed text delta's text; a failed run's message as an exception; anything else nothing.
    private static string? TextOf(string line)
    {
        using var json = JsonDocument.Parse(line);
        var root = json.RootElement;
        var type = root.GetProperty("type").GetString();
        if (type == "result" && root.TryGetProperty("is_error", out var isError) && isError.GetBoolean())
        {
            throw new InvalidOperationException($"claude -p failed: {(root.TryGetProperty("result", out var result) ? result.ToString() : line)}");
        }
        return type == "stream_event"
            && root.GetProperty("event") is var streamEvent
            && streamEvent.GetProperty("type").GetString() == "content_block_delta"
            && streamEvent.GetProperty("delta") is var delta
            && delta.GetProperty("type").GetString() == "text_delta"
            ? delta.GetProperty("text").GetString()
            : null;
    }
}
