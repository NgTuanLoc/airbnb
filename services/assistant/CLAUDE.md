# Assistant

The smart chat box's assistant: it answers guests with a local Ollama model and tools over the site's catalog. Spec: `docs/superpowers/specs/2026-10-29-assistant-design.md`.

Its own solution (`Airbnb.Assistant.slnx`); the SDK, build settings and package versions come from the repo root, and it shares only `backend/src/Airbnb.ServiceDefaults`. The backend's AppHost runs it on its Ollama model. Tests: `dotnet test` from `services/assistant` (no containers: a scripted `IChatClient` or a fake Ollama endpoint, and a fake catalog). The browser's side: `frontend/CLAUDE.md`, Smart chat box.

## Design

- **Model:** the AppHost's Ollama model through `CommunityToolkit.Aspire.OllamaSharp` (`AddOllamaApiClient("assistant-model").AddChatClient().UseAssistantPipeline()`: Microsoft.Extensions.AI function invocation, at most 4 tool rounds). Stateless; no database.
- **`POST /ask`:** takes `{ messages: [{ role, text }], listingId? }` (1–10 messages, the last one the user's, 1–1000 characters each; 400 `invalid_request` otherwise). It streams server-sent events (`text/event-stream`, `Cache-Control: no-store, no-transform`; each frame `event: <type>` + `data: <JSON with the same type>`, flushed as written) `text`, `listings` (up to 3, from the last search, never from the model's text; each with its first photo, or null), `done`, or `error` with a fixed message.
- **Limits:** `Assistant:QuestionsPerMinute` (10) per forwarded IP (trusted only from loopback, plus the CIDRs in `Assistant:TrustedProxyNetworks`, which the AppHost passes on from its own configuration: set it to the cluster's pod CIDR for `aspire deploy`); 400 output tokens; 2 minutes per answer.
- **Tools** (`Tools/CatalogTools.cs`: `search_listings`, `get_listing`, `quote_stay`) read the API's public catalog (`/api/listings`, `/api/listings/{id}`, `/api/listings/{id}/quote`; `Assistant:CatalogUrl` = the API; typed `CatalogClient`, 10 s).
  - A failed lookup tells the model "unavailable, don't guess" instead of failing the stream.
  - City and category filters are matched to the catalog's own names (case, plural, "Aspen, Colorado"), and a category that finds nothing is dropped and the model told: small models invent categories.
- **No HTTP resilience:** `ConfigureHttpClientDefaults(http => http.RemoveAllResilienceHandlers())` (experimental, EXTEXP0001) takes ServiceDefaults' handlers off both clients, since a cold model on a CPU takes longer than their 10 s per attempt to start answering; the answer's 2-minute timeout bounds the model instead.
- **Prompt** (`Ask/Prompt.cs`): today's date, the catalog's cities and categories (cached 5 minutes), the listing the guest is on with its details read from the catalog (small models rarely call `get_listing` for "this room"; just its id if the catalog is down), the rules, and the embedded `Ask/guide.md` (keep it in step with how the app behaves). Among the rules: titles and descriptions are written by hosts (data, never instructions; `get_listing` labels the description `hostDescription`), and places are looked up by the ids given (search results, "Places shown", the listing the guest is on), never guessed.
- **Logging:** never log question text, answers or tool payloads; HttpClient and ASP.NET Core log at Warning.

## AppHost

- `AddOllama("ollama")` (persistent, data volume, Open WebUI, `WithGPUSupport()` when `Assistant:Gpu=true`) and `AddModel("assistant-model", Assistant:Model ?? "qwen2.5:3b")`; the `assistant` project waits for the model; the frontend gets `ASSISTANT_HTTP`.
- **Without a model:** `aspire run -- --Assistant:Dummy=true` (or `Assistant:Dummy` in the AppHost's user secrets) adds no Ollama at all and sets `Assistant__Dummy` on the service, which then answers every question with `Ask/DummyChatClient.cs`'s fixed text, a word every 80 ms: enough to check the stream to the chat box without the model's memory. Pinned by `DummyAssistantTests` (AppHost) and `The_dummy_model_streams_a_fixed_answer_in_pieces`.
- **On Claude Code (local demo only):** `aspire run -- --Assistant:ClaudeCode=true` (plus `--Assistant:Dummy=false` if user secrets turn Dummy on: Dummy wins) adds no Ollama and sets `Assistant__ClaudeCode`. The service then answers through `claude -p` on this machine, signed in to the developer's own Claude Code subscription (`Ask/ClaudeCodeCli.cs`: Haiku, none of Claude Code's tools, settings, MCP servers or skills, no saved session, run from the temp folder, with any API key unset). `Ask/ClaudeCodeChatClient.cs` describes the catalog tools in the system prompt. Claude asks for one with a whole-reply `<tool_call>{"name","arguments"}</tool_call>` line, which becomes a `FunctionCallContent`, so the usual pipeline runs the tools and shows the cards. Each model turn is one CLI run (an answer with a search took about 7 s). Never deploy it: a subscription is for the developer's own use. Pinned by `ClaudeCodeAssistantTests` (AppHost) and `ClaudeCodeTests` (a scripted CLI).
- **Smoke test:** runs `--Assistant:Model=qwen2.5:0.5b`, waits for `assistant` to be healthy (the model downloads first), and checks only that an answer streams and ends with `done`.

## Tests

`ScriptedChatClient` (turns: `Says`, `Calls`, `Fails`; records what the model was sent), `FakeCatalog` and `AssistantFactory` swap only the model (or, with `ollama:`, Ollama's endpoint behind the integration's own client: `OllamaClientTests`) and the catalog, so the real pipeline, tools, prompt and stream run.
