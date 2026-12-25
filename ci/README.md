# Local CI

GitHub Actions no longer runs on its own: the checks run on your machine before a push, a signoff on `main` records
that they passed, and the cloud workflow (`.github/workflows/ci.yml`) runs only by hand (`gh workflow run CI`, or
**Run workflow**), for a check on a clean runner. The idea and its trade-offs: [I turned off CI for pull requests](https://milanjovanovic.tech/blog/i-turned-off-ci-for-pull-requests)

## Set up (once per clone)

```sh
git config core.hooksPath .githooks
```

From then on every `git push` runs `ci/local-ci.sh` first and is refused if it fails. Docker must be running (the
integration tests start Testcontainers).

## Run it yourself

```sh
sh ci/local-ci.sh             # what CI runs: frontend lint, types, API schemas, tests, build; backend and every service's tests
sh ci/local-ci.sh --apphost   # also the Aspire smoke test, which runs the browser suite (stop `aspire run` first: it needs port 3000)
sh ci/local-ci.sh --force     # run again even though this commit already passed
```

A commit that passed is remembered (`.git/local-ci-passed`, only for a clean working tree), so pushing it again or
signing it off doesn't rerun everything. Builds go to `ci/.local/artifacts` (gitignored), so a running Aspire stack's
locked files don't get in the way.

## Signoff on `main`

The hook can be skipped (`git push --no-verify`), so on its own it vouches for nothing. So GitHub requires that
someone ran the checks, with Basecamp's [gh-signoff](https://github.com/basecamp/gh-signoff) (the ruleset is installed
on the repository; each machine needs the extension):

```sh
gh extension install basecamp/gh-signoff    # once per machine
git push origin HEAD:refs/heads/<branch>    # GitHub needs the commit before it can be signed off
sh ci/local-ci.sh --signoff                 # runs the checks (or reuses the pass) and posts the `signoff` status
git push origin main                        # main accepts only a signed-off commit
```

The ruleset (`gh signoff install`, 2026-12-25) also refuses force pushes and deleting `main`. Repository admins
bypass it (gh-signoff's default): an admin's unsigned push goes through with a warning.

Pull requests from forks can't be signed off (posting a status needs push access), so outside contributions would need
cloud CI again. And nothing checks `main` on a clean runner by itself any more: run the workflow by hand when the machine's setup is
in doubt.
