using System.Runtime.CompilerServices;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.AI;

namespace Airbnb.Assistant.Ask;

// One run of Claude Code: the system prompt and the conversation in, the answer's text out as it's written.
public delegate IAsyncEnumerable<string> ClaudeCodeRun(string systemPrompt, string prompt, CancellationToken cancellationToken);

// The model when Assistant:ClaudeCode is true: the Claude Code CLI signed in on this machine (a local demo on the
// developer's own subscription, never production). Claude Code runs without its own tools, so the catalog tools are
// described in the system prompt and Claude asks for one with a tagged line, which becomes an ordinary function call:
// the pipeline runs it and asks again with the result, as with any model.
// ponytail: a whole `claude -p` run per model turn (about a second each), and a tool call must be the whole reply.
public sealed class ClaudeCodeChatClient(ClaudeCodeRun run) : IChatClient
{
    private const string Open = "<tool_call>";
    private const string Close = "</tool_call>";

    public async IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
        IEnumerable<ChatMessage> messages, ChatOptions? options = null, [EnumeratorCancellation] CancellationToken cancellationToken = default)
    {
        var conversation = messages.ToList();
        var reply = new StringBuilder();
        bool? isToolCall = null;
        await foreach (var piece in run(SystemPrompt(conversation, options), Prompt(conversation), cancellationToken))
        {
            if (isToolCall == false)
            {
                yield return new ChatResponseUpdate(ChatRole.Assistant, piece);
                continue;
            }
            reply.Append(piece);
            var head = reply.ToString().TrimStart();
            if (isToolCall is null && (head.Length >= Open.Length || !Open.StartsWith(head, StringComparison.Ordinal)))
            {
                isToolCall = head.StartsWith(Open, StringComparison.Ordinal);
                if (isToolCall == false)
                {
                    yield return new ChatResponseUpdate(ChatRole.Assistant, reply.ToString());
                }
            }
        }
        if (isToolCall == true)
        {
            yield return new ChatResponseUpdate(ChatRole.Assistant, [ToolCall(reply.ToString())]);
        }
        else if (isToolCall is null && reply.Length > 0)
        {
            yield return new ChatResponseUpdate(ChatRole.Assistant, reply.ToString());
        }
    }

    private static string SystemPrompt(List<ChatMessage> conversation, ChatOptions? options)
    {
        var prompt = new StringBuilder(string.Join("\n\n", conversation.Where(m => m.Role == ChatRole.System).Select(m => m.Text)));
        var tools = options?.Tools?.OfType<AIFunction>().ToList() ?? [];
        if (tools.Count > 0)
        {
            prompt.Append($$$"""


                # Tools

                To look something up, reply with exactly one line and nothing else, then wait for its result:
                {{{Open}}}{"name": "<tool>", "arguments": {...}}{{{Close}}}
                One tool per reply. Never write a tool's result yourself. The tools:
                """);
            foreach (var tool in tools)
            {
                prompt.Append($"\n- {tool.Name}: {tool.Description} Arguments (JSON Schema): {tool.JsonSchema.GetRawText()}");
            }
        }
        return prompt.ToString();
    }

    // The conversation as a transcript, tool calls and their results included, ending where Claude replies.
    private static string Prompt(List<ChatMessage> conversation)
    {
        var transcript = new StringBuilder();
        foreach (var message in conversation.Where(m => m.Role != ChatRole.System))
        {
            foreach (var content in message.Contents)
            {
                var line = content switch
                {
                    TextContent { Text: var text } when message.Role == ChatRole.User => $"Guest: {text}",
                    TextContent { Text: var text } => $"Assistant: {text}",
                    FunctionCallContent call => $"Assistant: {Open}{JsonSerializer.Serialize(new { name = call.Name, arguments = call.Arguments }, AIJsonUtilities.DefaultOptions)}{Close}",
                    FunctionResultContent result => $"Tool result: {JsonSerializer.Serialize(result.Result, AIJsonUtilities.DefaultOptions)}",
                    _ => null,
                };
                if (!string.IsNullOrWhiteSpace(line))
                {
                    transcript.AppendLine(line);
                }
            }
        }
        transcript.Append("\nReply to the guest as the assistant, or with one tool call line.");
        return transcript.ToString();
    }

    private static FunctionCallContent ToolCall(string reply)
    {
        var start = reply.IndexOf(Open, StringComparison.Ordinal) + Open.Length;
        var end = reply.IndexOf(Close, start, StringComparison.Ordinal);
        var json = (end < 0 ? reply[start..] : reply[start..end]).Trim();
        using var call = JsonDocument.Parse(json);
        var arguments = call.RootElement.TryGetProperty("arguments", out var args) && args.ValueKind == JsonValueKind.Object
            ? args.EnumerateObject().ToDictionary(p => p.Name, p => (object?)p.Value.Clone())
            : [];
        return new FunctionCallContent($"call_{Guid.NewGuid():N}", call.RootElement.GetProperty("name").GetString()!, arguments);
    }

    public async Task<ChatResponse> GetResponseAsync(IEnumerable<ChatMessage> messages, ChatOptions? options = null, CancellationToken cancellationToken = default)
    {
        var updates = new List<ChatResponseUpdate>();
        await foreach (var update in GetStreamingResponseAsync(messages, options, cancellationToken))
        {
            updates.Add(update);
        }
        return updates.ToChatResponse();
    }

    public object? GetService(Type serviceType, object? serviceKey = null) => serviceType.IsInstanceOfType(this) ? this : null;

    public void Dispose()
    {
        // Nothing to release: each run's process ends with its answer.
    }
}
