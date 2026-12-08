# Chat service

Guest–host messages, live over SignalR. Spec: `docs/superpowers/specs/2026-10-29-chat-service-design.md`.

Its own solution (`Airbnb.Chat.slnx`); the SDK, build settings and package versions come from the repo root, and it shares only `backend/src/Airbnb.ServiceDefaults`. The backend's AppHost runs it as two instances behind the YARP `gateway`. Tests: `dotnet test` from `services/chat` (Testcontainers: MongoDB, Redis; the service on real Kestrel so the hub runs over WebSockets). The browser's side: `frontend/CLAUDE.md`, Chat.

## Design

- **Tokens:** the backend's Identity module signs them (`POST /api/auth/chat-token`: `backend/CLAUDE.md`, Identity). The service validates them with JwtBearer (`Chat:TokenKey`, `MapInboundClaims = false`, `access_token` from the query for `/hub`); missing keys fail at startup.
- **Conversations:** `POST /conversations` (`X-Service-Key` = `Chat:ServiceKey`; only Next calls it, vouching for the listing's host) is idempotent per listing + guest (unique index; a duplicate-key insert returns the winner).
- **Hub `/hub`** (WebSockets only, `CloseOnAuthenticationExpiration`; `IUserIdProvider` = `sub`): `ListConversations`, `GetMessages`, `Send`, `MarkRead`; events `message` and `read`. Membership is checked on every call ("Conversation not found"); text is trimmed, 1–2000 characters; `SendLimiter` allows `Chat:MessagesPerMinute` (30) per user per instance.
- **Storage:** MongoDB (`chatdb`, database `chat`; collections `conversations` and `messages`, PascalCase fields, UTC `DateTime`s; no transactions on a standalone server).
- **Scale:** the Redis backplane (`ConnectionStrings:redis`, channel prefix `chat`) carries `Clients.Users` across the AppHost's two replicas.
- **Demo hosts:** the first guest message in a `hostIsDemo` conversation claims `AutoRepliedAt` with one conditional update, and `AutoReplies` (an in-memory channel and a `BackgroundService`) answers after `Chat:AutoReplyDelay` (1.5 s).
- **ASP.NET Core packages** are 11.0.0 or later: the first 11.0 release with the fixes for CVE-2026-70159 (a SignalR DoS) and CVE-2026-114147 (GHSA-wr8v-9x5q-ggcm, in the Redis backplane).

## AppHost

- `mongo` (persistent, data volume, Mongo Express; `GLIBC_TUNABLES=glibc.pthread.rseq=1` here and in the chat tests' container, since MongoDB 8's tcmalloc crashes on Linux 6.19+ otherwise: SERVER-121912).
- Parameters `chat-service-key` and `chat-token-key`.
- The YARP `gateway` (`Aspire.Hosting.Yarp`, route `/chat/{**catch-all}` → chat, prefix removed; `Logging__LogLevel__Default` at Warning, because hub URLs carry tokens in their query string; the image has no appsettings.json, so Default covers every category, and Helm can't address a variable with a dotted category name).
- The frontend gets `CHAT_HTTP`, `CHAT_SERVICE_KEY` and `CHAT_HUB_URL`. Next's server calls to the API stay direct, since a containerized gateway would merge every client IP for the rate limiter.
- **Smoke test:** registers a fresh user through the frontend and chats with l13's demo host through the gateway.
