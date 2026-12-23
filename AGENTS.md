# AGENTS.md — development workflow

Rules for anyone (human or AI agent) changing this repository. Read this
before you branch, commit, open a PR or think about deploying.

## Branches

| Branch | Role | Deploys to | How |
|---|---|---|---|
| `main` | Default branch, trunk and production. Base for all work. | https://study.danielperr.com (Worker `study-deadlines`) | Automatically, by GitHub Actions, on every push to `main` |
| `claude/*`, `feat/*`, `fix/*`, … | Short-lived work branches | Nowhere | — |

There is no `dev` stage. The project owner is the only user, so changes go
straight to `main` and a bad one is reverted. Do not branch from, target or
recreate `dev`.

## Deployment policy

- Deploys happen **only** through the GitHub Actions workflow
  [.github/workflows/ci.yml](.github/workflows/ci.yml), triggered by a push to
  `main`. There are no other deploy paths.
- **Manual deployments are forbidden.** Do not run `wrangler deploy`,
  `wrangler versions upload`, `wrangler versions deploy`, `wrangler rollback`,
  `wrangler preview` or any other command that publishes, from a laptop, an
  agent session or anywhere else. There are deliberately no `deploy` npm
  scripts, and agents are blocked from these commands in
  [.claude/settings.json](.claude/settings.json).
- To undo a bad release, revert the commit (`git revert`) through a PR into
  `main`; the build redeploys. The one exception is an emergency rollback when a
  revert can't land fast enough: only the project owner does that, by hand, from
  the Cloudflare dashboard, and follows up with a revert on `main` so git and
  production agree again.
- A revert restores code, not data. The app's data lives in the browser's
  localStorage, so take extra care with changes to the stored format
  (`src/course/store.js`) and say so in the PR.

## Lifecycle of a change

1. **Branch from `main`.**
   `git fetch origin && git switch -c claude/<short-topic> origin/main`
2. **Build it, test first.** Write or update tests in `tests/` before the code
   (see the TDD rule in the user's global instructions). Keep `npm test` green.
3. **Check it locally.** `python3 tools/serve.py` serves the app at
   http://localhost:8173. Run `npm run build` if you touched anything the build
   or service worker cares about (`tests/sw.test.js` and `tests/build.test.js`
   catch a module missing from the offline cache).
4. **Open a PR into `main`.** Conventional-commit messages
   (`feat:`, `fix:`, `refactor:`, `docs:`, `test:`, `chore:`, `perf:`, `ci:`).
   The PR description says what changed and how it was tested.
5. **Merge once CI is green**, with a merge commit. Production updates by itself
   within a few minutes.
6. **Delete the work branch.**

## Rules for AI agents

- Your working base is **`main`**. Merge your own PR once `check` is green; you
  don't need to ask first, unless the user wants to see the change before it
  ships.
- Never push to `main` directly; go through a PR, so the tests run first.
- Never force-push `main`.
- Never deploy by hand. "Deploy" means "get it merged into `main`".
- `npm test` must pass before you open a PR.
- Do not change `wrangler.jsonc` routes or environments without the user asking.
  The leftover `dev` environment there is unused and must keep `"routes": []`.

## Deployment pipeline (GitHub Actions)

[.github/workflows/ci.yml](.github/workflows/ci.yml) runs on every PR into
`main` and every push to it:

| Trigger | Job `check` | Job `deploy` |
|---|---|---|
| PR into `main` | `npm ci`, `npm test`, `npm run build` | — |
| Push to `main` | same | `wrangler deploy` → Worker `study-deadlines` (GitHub environment `production`) |

A failing test or build fails `check`, and nothing is deployed. Deploys never
overlap (a newer push waits).

Secrets live in GitHub:

| Where | Secret | Value |
|---|---|---|
| Settings → Environments → `production` → Environment secrets | `CLOUDFLARE_API_TOKEN` | Token scoped to Worker `study-deadlines` plus zone `danielperr.com` (custom domain) |
| Settings → Secrets and variables → Actions → Repository secrets | `CLOUDFLARE_ACCOUNT_ID` | Cloudflare account ID (not a secret) |

Do not add a repository-level `CLOUDFLARE_API_TOKEN`: a missing environment
secret would silently fall back to it. The `production` environment's deployment
branch rule should allow only `main`. The deploy job fails with a clear error if
a secret is missing.

Cloudflare Workers Builds (the dashboard Git integration) must stay
**disconnected**, or every push deploys twice.

### Debugging a failed run

Agents may read and re-run workflow runs; re-running redeploys the same commit
and is the one allowed way to retry a deploy.

```bash
gh run list --workflow ci.yml --limit 5
gh run view <run-id> --log-failed
gh run rerun <run-id> --failed
```

Editing the workflow is a normal change: branch from `main` and open a PR.

## Project basics

See [README.md](README.md) for what the app is, how to run it and how the code
is laid out.
