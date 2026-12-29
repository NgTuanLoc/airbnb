#!/usr/bin/env sh
# Runs on this machine what .github/workflows/ci.yml runs on GitHub, so pull requests need no cloud CI
# (https://milanjovanovic.tech/blog/i-turned-off-ci-for-pull-requests). The pre-push hook (.githooks/pre-push) runs it.
#
#   sh ci/local-ci.sh             frontend, admin console, backend and every service (Docker must be running: Testcontainers)
#   sh ci/local-ci.sh --apphost   also the Aspire smoke test and both browser suites (stop `aspire run` first: ports 3000,
#                                 3101, 5301 and 5399 must be free, and Vite allows one dev server per app)
#   sh ci/local-ci.sh --signoff   then post the `signoff` commit status with gh-signoff (after pushing; see ci/README.md)
#   sh ci/local-ci.sh --force     run even if this commit already passed
set -eu

root=$(git rev-parse --show-toplevel)
cd "$root"
apphost=false signoff=false force=false
for arg in "$@"; do
  case "$arg" in
    --apphost) apphost=true ;;
    --signoff) signoff=true ;;
    --force) force=true ;;
    *) echo "unknown option: $arg" >&2; exit 2 ;;
  esac
done

head=$(git rev-parse HEAD)
marker="$(git rev-parse --git-dir)/local-ci-passed"
# A commit that passed once passes again: pushing it twice, or signing it off, doesn't rerun everything.
if [ "$force" = false ] && [ -f "$marker" ] && [ "$(cat "$marker")" = "$head" ] && [ -z "$(git status --porcelain)" ]; then
  echo "local CI already passed for $head"
else
  # Builds go to their own folder, so a running Aspire stack's locked files don't get in the way.
  artifacts="$root/ci/.local/artifacts"
  step() { printf '\n== %s\n' "$1"; }

  step "frontend: lint, types, API schemas, tests, build"
  # API schemas: what the OpenAPI document generates (the backend's ApiContractTests check the document itself). Line
  # endings aside: orval writes LF, and a Windows checkout (core.autocrlf) has CRLF.
  schemas=$(mktemp -d)
  (cd frontend && npm run lint && npx tsc --noEmit \
    && cp -r lib/api-client/generated "$schemas/" && npm run api:generate && diff --strip-trailing-cr -r "$schemas/generated" lib/api-client/generated \
    && npm test && npm run build)

  step "admin console: lint, types, contract schemas, tests, build"
  admin_schemas=$(mktemp -d)
  (cd admin/web && npm run lint && npm run typecheck \
    && cp -r src/api/generated "$admin_schemas/" && npm run api:generate && diff --strip-trailing-cr -r "$admin_schemas/generated" src/api/generated \
    && npm test && npm run build)
  (cd admin && dotnet test --project tests/Airbnb.Admin.Tests --artifacts-path "$artifacts/admin")

  step "backend: unit, architecture and integration tests"
  for project in Airbnb.UnitTests Airbnb.ArchitectureTests Airbnb.Api.Tests; do
    (cd backend && dotnet test --project "tests/$project" --artifacts-path "$artifacts/backend")
  done

  # Every test project of each service's solution (payments has two: the service and its fake provider).
  for service in notifications payments chat assistant audit; do
    for tests in "services/$service"/tests/*/; do
      step "$service: $(basename "$tests")"
      (cd "services/$service" && dotnet test --project "tests/$(basename "$tests")" --artifacts-path "$artifacts/$service")
    done
  done

  if [ "$apphost" = true ]; then
    step "Aspire smoke test and the browser suite"
    (cd frontend && npx playwright install chromium)
    (cd backend && dotnet test --project tests/Airbnb.AppHost.Tests --artifacts-path "$artifacts/backend")
    step "admin console: the browser suite against a fake API and audit service"
    (cd admin/web && npm run e2e)
  fi

  # Only a clean tree's commit is vouched for: uncommitted changes weren't what got pushed.
  if [ -z "$(git status --porcelain)" ]; then echo "$head" > "$marker"; fi
  printf '\nlocal CI passed for %s\n' "$head"
fi

if [ "$signoff" = true ]; then
  # By sha: plain `gh signoff` refuses while the local branch is ahead of its remote (main, before it's pushed), though
  # the commit is already on GitHub through the branch pushed first.
  gh signoff --commit "$head"
fi
