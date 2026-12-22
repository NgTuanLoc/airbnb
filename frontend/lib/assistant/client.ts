import { assistantEventSchema, type AskRequest, type AssistantEvent } from "./schemas";

const FAILED = "The assistant couldn't answer just now. Try again in a moment.";
const TOO_MANY = "You're asking quickly. Wait a minute and try again.";

/**
 * Asks the assistant (through POST /api/assistant) and hands over each event of its answer as it arrives. Rejects
 * when the question is refused; a failure partway through arrives as an `error` event instead.
 */
export async function askAssistant(request: AskRequest, onEvent: (event: AssistantEvent) => void, signal?: AbortSignal): Promise<void> {
  const response = await fetch("/api/assistant", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(request),
    signal,
  });
  if (!response.ok || !response.body) {
    if (response.status === 429) throw new Error(TOO_MANY);
    const body: unknown = await response.json().catch(() => undefined);
    const reason = typeof body === "object" && body !== null && "error" in body && typeof body.error === "string" ? body.error : FAILED;
    throw new Error(reason);
  }

  // Server-sent events (EventSource can't POST): a blank line ends each event, though the network may cut one anywhere.
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffered = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffered = (buffered + value).replaceAll("\r\n", "\n");
    let end = buffered.indexOf("\n\n");
    while (end >= 0) {
      emit(buffered.slice(0, end), onEvent);
      buffered = buffered.slice(end + 2);
      end = buffered.indexOf("\n\n");
    }
  }
  emit(buffered, onEvent);
}

// An event's `data:` lines hold its JSON (the type is in it too); one this page doesn't know is skipped rather than
// failing the answer.
function emit(frame: string, onEvent: (event: AssistantEvent) => void): void {
  const data = frame
    .split("\n")
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).replace(/^ /, ""))
    .join("\n");
  if (!data) return;
  let json: unknown;
  try {
    json = JSON.parse(data);
  } catch {
    return;
  }
  const parsed = assistantEventSchema.safeParse(json);
  if (parsed.success) onEvent(parsed.data);
}
