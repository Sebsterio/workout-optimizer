# Workout Optimizer

Local-first workout tracker PWA: an Express + MongoDB API and a React single-page app. It is being revived from a 2020
prototype into a production-quality, open-source (MIT) portfolio product. There is one developer; Claude orchestrates.

## Start every session
1. Read [docs/STATUS.md](docs/STATUS.md) for the current state, the next step and open decisions. Not [docs/LOG.md](docs/LOG.md): grep it only when a past change's history matters.
2. Read the current milestone in [docs/ROADMAP.md](docs/ROADMAP.md). Work on that milestone unless told otherwise.
3. As needed, read [docs/PRODUCT.md](docs/PRODUCT.md) for intent and requirements, and [docs/decisions/](docs/decisions/README.md) for the ADRs.

The user is the source of intent. Code shows what exists; comments, old docs and old rules may be wrong. Ask when unsure.

## Standing rules
- Never commit or push to `main`. All work goes through feature branches and squash-merged PRs. The `main` ruleset
  requires a PR and the `ci-pass` check, and `.claude/hooks/guard-push.mjs` blocks pushes to `main` and force-pushes.
- New CI jobs go under `needs` of `ci-pass` in `.github/workflows/ci.yml`, never into the ruleset.
- Ask before spending money, creating external accounts or resources, or rewriting history.
- Verify with commands before calling anything done. Keep docs/STATUS.md current; log forced or surprising things in docs/LOG.md.
- When proposing an automation technique, briefly say why it fits, its token cost and what to watch. Start simple.
- Suggest tools and platforms with reasons and cost. Install nothing without approval. An approved milestone plan that
  names a dependency counts as approval; anything it doesn't name needs a separate approval.

## Autonomy ([ADR 0011](docs/decisions/0011-agent-autonomy.md); M4 run: [ADR 0028](docs/decisions/0028-m4-integration-branch.md))
- Allowed without asking:
  - Create branches and worktrees, commit, push feature branches and open PRs.
  - Run project installs (`npm ci`), builds and tests.
  - Start subagents.
- You may merge a PR yourself only if every check is green and it touches nothing but:
  - docs (`*.md`, `docs/**`),
  - test files,
  - version bumps of existing devDependencies (with their lockfile changes).
- Never self-merge any of these: app source, runtime dependencies, new packages, `.github/**`, `.claude/**`,
  `CLAUDE.md`, rulesets. Everything else waits for the user to review and merge.

## Subagents: always pick the model, and say which one and why in one line
- **haiku**: mechanical lookups and listings (versions, file inventories, counts).
- **sonnet**: reading and summarizing code (the default for survey work), writing tests, mechanical migrations.
- **opus**: only where judgment matters: architecture, security, conflicting evidence, final reviews.

Prefer the project agents in `.claude/agents/` (explorer, reviewer, test-writer, migrator, scout), which set their
own model. Never leave any other subagent on the default model (built-in Explore would run on Opus). Ask for summaries
that hold only what you need to act on (findings with `path:line`), not file contents.

## Token discipline
- Skip `node_modules/`, lockfiles (note versions only), `client/build/` and assets.
- Read narrowly: tree, manifests, entry points, then targeted files.
- Git history was mined once (2026-12-02); its conclusions are in PRODUCT.md and the ADRs. Don't mine history again
  unless the user asks.
- Never read, print or log `.env` values. Refer to variables by name only.

## Where knowledge goes ([ADR 0015](docs/decisions/0015-knowledge-in-repo.md))
- Keep project knowledge in the repo, never in auto memory, which doesn't reach cloud sessions.
- When the user corrects you or a lesson recurs, record it in the narrowest place:
  - a nested `CLAUDE.md` for one area,
  - `.claude/rules/*.md` with `paths:` for file-type conventions,
  - a skill for a repeatable procedure,
  - an ADR in `docs/decisions/` for a decision.
- Keep this file lean (under 100 lines). At the end of each milestone, ask the user to run `/doctor prompt-audit` (a
  built-in command Claude can't invoke), audit CLAUDE.md, `.claude/` and `docs/` yourself, and prune stale or
  conflicting instructions.

## Repo layout
- Server: `server.js` loads `.env`, connects to MongoDB and listens; `server/app.js` builds the Express app (tests import
  it). Routes are in `server/routes/api/*`, models in `server/models/*`, JWT middleware in `server/middleware/auth.js`.
- Client: `client/` is a Create React App app.
  - `src/containers/*`: pages and features, each split into `*.container.jsx` and a presentational component.
  - `src/components/*`: shared UI.
  - `src/state/*`: Redux slices, each with actions, types and reducer files; selectors, operations, utils as needed.
  - `src/style/`: SCSS.
- Docs: `docs/` holds product, roadmap, status and decisions. Tests: `test/api`, `test/e2e`, `client/test/unit`.

## Commands (verified in M1 and M2 on Node 26; see README "Getting started" and "Testing")
- Install: `npm ci; npm ci --prefix client`.
- `npm run dev`: API on :5000 and the client dev server on :3000, which proxies to the API. nodemon also restarts on
  edits under `scripts/`. When stopped from a background task on Windows, the node children can keep :3000/:5000;
  end them by PID.
- `npm run client-build`, then production mode in PowerShell: `$env:NODE_ENV='production'; npm start`.
- `node scripts/smoke.mjs`: API smoke test against a running server (`BASE_URL`, default :5000). It writes to the dev
  DB and cleans up after itself.
- Client lint: `npm run lint --prefix client` runs ESLint, then stylelint (both clean after M1). Its exit code reflects
  only stylelint (the script joins them with `&`), so read the ESLint output too.
- Tests (Vitest, no `.env` needed): `npm test` runs both projects; `npm run test:api` runs the API tests in `test/api/`
  against an in-memory MongoDB (pinned in `package.json` `config`; the first run downloads it, about 600 MB on Windows,
  to `~/.cache/mongodb-binaries`); `npm run client-test` runs the client unit tests in `client/test/unit/`. All three go
  through `scripts/vitest.mjs`, which avoids a Windows drive-letter case bug. Expected-fail tests use `it.fails("#<n>: …")`.
- End-to-end: `npm run client-build`, then `npm run test:e2e` (Playwright, Chromium; first run `npx playwright install
  --only-shell chromium`). Own server on :5055, in-memory MongoDB, no `.env`. Selectors live only in `test/e2e/pages/`;
  expected-fail tests use `test.fail()` with an `issue` annotation. Never run `test:e2e:ui`/`:debug` (user-only; they block).
- Root `.env` needs `MONGO_URI` and `JWT_SECRET` (optional: `PORT`, `NODE_ENV`). `client/.env` is optional.

## Environment
Windows with PowerShell 5.1 (no `&&`) and Git Bash. Node 26.14, npm 11, gh 2.106. No Docker.
Worktrees and any other scratch folders: create them by hand, only in the project's parent folder
(`C:/Users/sebst/Dev/PROJECTS/`, e.g. `../wo-<name>`), never directly under `C:/` or elsewhere (the Agent tool's
`isolation: "worktree"` fails on the drive-letter case). Push from one with `git push origin <branch>`: the push guard reads the main checkout's branch.

## Conventions
- Branch prefixes: `feat/`, `fix/`, `chore/`, `docs/`, `test/`, followed by a short kebab-case name. One concern per PR.
- Conventional Commits (`feat: …`, `fix: …`, `docs: …`). PRs are squash-merged.
- Every PR description says what changed, why, and how it was verified (commands and results).
