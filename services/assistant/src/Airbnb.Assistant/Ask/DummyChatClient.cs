using System.Runtime.CompilerServices;
using Microsoft.Extensions.AI;

namespace Airbnb.Assistant.Ask;

// The model when Assistant:Dummy is true: no Ollama, just a fixed answer streamed word by word, for checking the
// stream from here to the chat box on a machine that can't spare the model's memory.
public sealed class DummyChatClient : IChatClient
{
    private const string Answer =
        "This is a dummy answer: the assistant runs without its model (Assistant:Dummy), so every question gets this "
        + "same text, streamed a word at a time to show the stream works end to end.";

    private static readonly TimeSpan Pause = TimeSpan.FromMilliseconds(80);

    public async IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
        IEnumerable<ChatMessage> messages, ChatOptions? options = null, [EnumeratorCancellation] CancellationToken cancellationToken = default)
    {
        foreach (var word in Answer.Split(' '))
        {
            await Task.Delay(Pause, cancellationToken);
            yield return new ChatResponseUpdate(ChatRole.Assistant, word + " ");
        }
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
        // Nothing to release.
    }
}
