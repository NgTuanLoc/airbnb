using System.Runtime.CompilerServices;
using System.Text.Json;
using Airbnb.Assistant.Ask;
using static Airbnb.Assistant.Tests.Asking;

namespace Airbnb.Assistant.Tests;

// Assistant:ClaudeCode: the model is the Claude Code CLI on this machine (`claude -p`), here a scripted stand-in. The
// rest is real: the pipeline runs the tools Claude asks for in its tagged lines, and the cards come from the catalog.
public sealed class ClaudeCodeTests
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    // Plays one reply, in pieces, per run, and records what each run was given.
    private sealed class FakeClaudeCode(params string[][] replies)
    {
        private readonly Queue<string[]> _replies = new(replies);

        public List<(string System, string Prompt)> Runs { get; } = [];

        public async IAsyncEnumerable<string> RunAsync(string systemPrompt, string prompt, [EnumeratorCancellation] CancellationToken cancellationToken)
        {
            Runs.Add((systemPrompt, prompt));
            foreach (var piece in _replies.Count > 0 ? _replies.Dequeue() : ["(no more replies)"])
            {
                await Task.Yield();
                yield return piece;
            }
        }
    }

    private static async Task<List<JsonElement>> AskAsync(AssistantFactory factory, object body)
    {
        using var client = factory.CreateClient();
        using var response = await Asking.AskAsync(client, body, Ct);
        response.EnsureSuccessStatusCode();
        return await EventsAsync(response, Ct);
    }

    private static string TextOf(List<JsonElement> events) =>
        string.Concat(events.Where(e => TypeOf(e) == "text").Select(e => e.GetProperty("text").GetString()));

    [Fact]
    public async Task Claude_codes_answer_streams_as_it_is_written()
    {
        var claude = new FakeClaudeCode(["Hello", " there."]);
        await using var factory = new AssistantFactory(new ClaudeCodeChatClient(claude.RunAsync));

        var events = await AskAsync(factory, Question("Hi"));

        Assert.Equal(["text", "text", "done"], events.Select(TypeOf));
        Assert.Equal("Hello there.", TextOf(events));
        Assert.Contains("Guest: Hi", claude.Runs[0].Prompt);
    }

    [Fact]
    public async Task A_tool_call_line_runs_the_tool_and_its_places_show_as_cards()
    {
        var claude = new FakeClaudeCode(
            ["<tool_", """call>{"name":"search_listings","arguments":{"city":"Aspen"}}</tool_call>"""],
            ["Two cabins in Aspen."]);
        await using var factory = new AssistantFactory(new ClaudeCodeChatClient(claude.RunAsync));

        var events = await AskAsync(factory, Question("Cabins in Aspen?"));

        Assert.Equal("Two cabins in Aspen.", TextOf(events));
        var cards = events.Single(e => TypeOf(e) == "listings").GetProperty("listings");
        Assert.Equal(["l13", "l14"], cards.EnumerateArray().Select(l => l.GetProperty("id").GetString()).Order());
        // Claude was told the tools, then given the search's result to answer from.
        Assert.Contains("search_listings", claude.Runs[0].System);
        Assert.Contains("Pine cabin", claude.Runs[1].Prompt);
    }
}
