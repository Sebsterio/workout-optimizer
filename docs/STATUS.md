# Status

Last updated: 2026-12-03

## Current state
- **Milestone:** M0 in progress. Discovery PR #5 merged; housekeeping, repo settings and ruleset done; guardrails PR
  #12 open.
- **Build:** dependencies aren't installed, and the build is expected to fail: Create React App 5, React 16 and
  Mongoose 5 on Node 26.14. There are no working tests.
- **Repo:**
  - Public on GitHub, MIT license. Default branch is `main` (renamed from `master`).
  - Tags on the remote: `archive/theme-js-2024` (520de02), `archive/glass-ui-2024` (b87cd1e), `legacy-2020` (98af34e).
- **Secrets:** no live credentials in history. The old `config/default.json` in commit 951ac44 is treated as exposed
  and gets rotated ([ADR 0012](decisions/0012-repo-housekeeping-and-secrets.md)).
- **Local environment:** the root `.env` holds `MONGO_URI` and `JWT_SECRET`; `client/.env` holds `ESLINT_USE_FLAT_CONFIG`.
  Values were not read. Whether the 2020 database still exists is unknown.

## Next step
M0: the user merges the guardrails PR (#12); then milestones and issues (task 7). User: rotate `JWT_SECRET` and the old Atlas cluster, create the dev database (task 3)
(see [ROADMAP.md](ROADMAP.md#m0-safety-net-and-guardrails)).

## Known issues (move to GitHub issues in M0, then delete this section)
Security (fix before any public deploy; M4/M6):
- `POST /api/program/publish` requires no login, and the author name is free text (`server/routes/api/program.js:58`).
- No input validation, so register and login are open to NoSQL injection (`server/routes/api/auth.js`).
- Programs sync builds a regex from saved ids without escaping, and an empty list matches every program
  (`server/routes/api/programs.js:52-57`).
- Clients choose their own program `id`, so ids can collide across users. Program update writes whatever fields the
  client sends.
- Tokens never expire (no `expiresIn`). CORS is open to all origins. No rate limiting, no helmet.
- Error responses include internal error messages, and login reveals whether an account exists.
- Async route handlers have no try/catch, so an unhandled rejection crashes Node.
- Deleting a user leaves their logs, programs and lists behind.

Bugs:
- `new Date().getTime(localDate)` ignores its argument, so sync always reports "changed"
  (`server/routes/api/log.js:32`, `server/routes/api/programs-list.js:57`).
- `PTs` is read in `server/routes/api/log.js:14`, but it isn't in the schema.
- The create-on-404 fallback in `updateRemoteProgram` never runs, because axios throws on 404 first
  (`client/src/state/programs/programs.operations.js:233`).
- The `LOG_SYNCED` reducer drops the rest of the log state (`client/src/state/log/log.reducer.js:42-47`).
- Some API calls use `api/...` without a leading slash, which breaks under nested routes.
- The only test, `client/src/containers/app/app.test.js`, renders `<App />` without a store or router, so it probably fails.

## Log
- 2026-12-02: Discovery.
  - Surveyed the code with 3 Sonnet subagents and mined git history in one pass.
  - Interviewed the user over 4 rounds.
  - Wrote CLAUDE.md, PRODUCT.md, ROADMAP.md, this file and ADRs 0001–0015.
- 2026-12-03: M0 started.
  - Upgraded gh 2.2.0 → 2.106.0 (`winget upgrade --id GitHub.cli`), moved up from task 8 with the user's approval.
  - Pushed `chore/discovery` and opened the discovery PR.
  - Housekeeping: pushed the 2 archive tags and `legacy-2020`; deleted `refactor-design-system`, `temp/styles`,
    `setup-agents` and the 3 `dependabot/*` branches; renamed `master` to `main`.
  - `gh auth setup-git`: the stale HTTPS credential failed pushes; gh is now Git's credential helper.
  - Local gitleaks 8.30.1 scan of all 232 commits: no leaks, so no `.gitleaksignore` is needed.
  - Guardrails PR: CI (gitleaks + `ci-pass`), `.env.example` files, `.gitignore`, `.claude/` settings, push-guard hook
    and 5 subagents, PR template. Hook tested with 21 sample commands.
  - Repo settings: squash merge only, auto-delete head branches, secret scanning and push protection on, Dependabot
    alerts on, Dependabot security-update PRs off.
  - Ruleset `main` (id 28653608) on the default branch: PR required (0 approvals, squash only), `ci-pass` required,
    no deletion, no force-push, linear history, no bypass.
  - Closed Dependabot PRs #6–#11 (node-forge, minimatch, express/path-to-regexp, ws, proxy-addr, compression); to be
    tracked in an M4 issue.
