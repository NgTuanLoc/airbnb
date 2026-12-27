# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository. It covers the whole repo; each area has its own CLAUDE.md with the details, loaded when you work there: `frontend/CLAUDE.md`, `backend/CLAUDE.md` and `services/<name>/CLAUDE.md`.

## Repository layout

Monorepo. The root solution, `Airbnb.slnx`, holds every .NET project (the backend's and the services') for the IDE, `dotnet build`/`dotnet test` and the Sonar scan. Each service also keeps its own solution (`dotnet test` in its folder), and CI names test projects directly.

- `frontend/`: the Next.js 16 app. All frontend commands run from `frontend/`.
- `backend/`: ASP.NET Core (.NET 11) modular monolith orchestrated by Aspire 17. Its AppHost runs everything, the services, the frontend and the admin console included.
- `admin/`: the operator console (`admin/CLAUDE.md`): a .NET backend that holds the keys and a React SPA (`admin/web`, port 3001), reading the API's `/api/admin` and the audit trail. SPA commands run from `admin/web/`.
- `services/`: microservices, each with its own solution (`Airbnb.<Name>.slnx`), sharing only `backend/src/Airbnb.ServiceDefaults`:
  - `notifications/`: booking emails, review reminders and the site's announcements.
  - `payments/`: card payments, plus the fake payment provider they go through.
  - `chat/`: guest–host messages over SignalR, two instances behind the YARP `gateway`.
  - `assistant/`: the smart chat box, answering with the AppHost's Ollama model.
  - `audit/`: the audit trail: who did what to which account, listing, booking or payment, append-only.
- `docs/`: specs (`docs/superpowers/specs/`, one design per feature) and plans. `docs/architecture/`: archify diagrams of every feature (standalone HTML generated from `source/*.json`; start at `overview.html`; its README has the regenerate command). Sonar skips the generated HTML.
- `tools/sonar/`: the local SonarQube scan (below).
- `ci/`: local CI (below).
- `notebooks/`: a SQL notebook of read-only queries against the backend's PostgreSQL database.
- `.devcontainer/`: Linux dev container (docker-in-docker, Node 24, the Aspire CLI pinned in `postCreateCommand` to the AppHost's Aspire version) for Macs older than macOS 15, which can't run Aspire's orchestrator, and for Codespaces. .NET builds go to `$ArtifactsPath` (`/home/vscode/artifacts`), not `bin/`/`obj/`, and `frontend/node_modules`, `frontend/.next` and `~/.microsoft` (user secrets) are volumes: sharing them with the host breaks the other side.

## Shared .NET settings

Every .NET project, backend and services, takes these from the repo root:
- `global.json`: the SDK (11.0.100, rolling forward to the latest feature band), the test runner (Microsoft.Testing.Platform) and, under `msbuild-sdks`, the `Azure.Functions.Sdk` version (the photo processor's generated extensions project names that SDK without one).
- `Directory.Build.props`: `net11.0`, nullable, implicit usings, warnings as errors (so xUnit tests pass `TestContext.Current.CancellationToken`), and runtime async (`runtime-async=on`: .NET 11 runs async methods itself, without compiler-generated state machines).
- `Directory.Packages.props`: every package version, and nowhere else (Central Package Management with transitive pinning).
- `Directory.Build.targets`, imported for solutions by `Directory.Solution.targets`: generates the photo processor's Functions extension payload on restore (AZFW0108).
- `backend/dotnet-tools.json`: `dotnet-ef`.

## Commands

| Command | From | What |
|---|---|---|
| `aspire run` | `backend/` (PowerShell, Docker running) | the whole stack and the Aspire dashboard |
| `dotnet test --solution Airbnb.slnx` | the root | every .NET test project |
| `npm test` / `npm run e2e` | `frontend/` | Vitest / Playwright (against `aspire run`) |
| `npm test` / `npm run e2e` | `admin/web/` | Vitest / Playwright (against a fake upstream; stop `aspire run`'s console first) |
| `sh ci/local-ci.sh` | the root | what CI runs |
| `pwsh tools/sonar/scan.ps1` | the root | the SonarQube scan |

The area CLAUDE.md files have the rest.

## Local CI

`sh ci/local-ci.sh` runs what `.github/workflows/ci.yml` runs (`--apphost` adds the Aspire smoke test, which runs the browser suite). The `.githooks/pre-push` hook runs it (enable per clone: `git config core.hooksPath .githooks`). GitHub Actions runs only by hand (`gh workflow run CI`). `main` requires the `signoff` status (gh-signoff): push a branch, `sh ci/local-ci.sh --signoff`, then push `main`. See `ci/README.md`.

## Code quality (SonarQube)

`pwsh tools/sonar/scan.ps1` (Docker) runs SonarQube Community Build on localhost:9000 and scans three projects, `airbnb-dotnet` (backend, services, the admin backend and the repo's other files), `airbnb-frontend` and `airbnb-admin-web`, with the tests' coverage (`-SkipTests` reuses the last run's).
- Open issues land in `tools/sonar/.local/issues-<project>.json` (gitignored, like the generated admin password and token). Versions are pinned at the top of the script; see its README.
- Keep it at zero issues. Suppress a false positive in code with its reason, never in the dashboard: `// NOSONAR: why` on the reported line (for JSX, the element's first line); in C#, `[SuppressMessage("Sonar", "Sxxxx", Justification = "...")]` or `#pragma warning disable X // why`.
