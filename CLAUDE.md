# Workout Optimizer

Local-first workout tracker PWA (Express + MongoDB API, React single-page app, TypeScript), revived from a 2020
prototype into a production-quality, open-source (MIT) portfolio product. One developer; Claude orchestrates.

## Start every session
1. Read [docs/STATUS.md](docs/STATUS.md) for the current state, the next step and open decisions. Not [docs/LOG.md](docs/LOG.md): grep it only when a past change's history matters.
2. Read only the current milestone's section of [docs/ROADMAP.md](docs/ROADMAP.md) (`grep -n '^## '`, then Read with an offset). Work on that milestone unless told otherwise.
3. Read the [docs/spec/](docs/spec/README.md) file for the area you touch: the behaviour, with requirement IDs, and the domain terms in `general.md`.
4. As needed, read [docs/PRODUCT.md](docs/PRODUCT.md) for intent and scope, and [docs/decisions/](docs/decisions/README.md) for the ADRs.

The user is the source of intent, recorded in docs/spec/. When code, tests or docs disagree with the spec, the spec wins. When it is silent, ask the user; don't infer intent from code, which shows only what exists.

## Standing rules
- Never commit or push to `main`. All work goes through feature branches and PRs, squash-merged by default
  ([ADR 0029](docs/decisions/0029-merge-methods.md)). The `main` ruleset requires a PR and the `ci-pass` check, and
  `.claude/hooks/guard-push.mjs` blocks pushes to `main` and `run/**` and force-pushes.
- New CI jobs go under `needs` of `ci-pass` in `.github/workflows/ci.yml`, never into the ruleset.
- Ask before spending money, creating accounts or hosted resources on outside services (cloud, hosting, SaaS), or
  rewriting git history. Issues, labels, milestones and comments in this repo are routine.
- Verify with commands before calling anything done. Keep docs/STATUS.md current; log forced or surprising things in docs/LOG.md.
- When proposing an automation technique, briefly say why it fits, its token cost and what to watch. Start simple.
- Suggest tools and platforms with reasons and cost. Install nothing without approval. An approved milestone plan that
  names a dependency counts as approval; anything it doesn't name needs a separate approval.

## Autonomy ([ADR 0011](docs/decisions/0011-agent-autonomy.md))
- Allowed without asking: create branches and worktrees, commit, push feature branches and open PRs; run project
  installs (`npm ci`), builds and tests; start subagents.
- You may merge a PR yourself, by squash only, if every check is green and it touches nothing but docs (`*.md`,
  `docs/**`), test files, or version bumps of existing devDependencies (with their lockfile changes).
- Never self-merge any of these: app source, runtime dependencies, new packages, `.github/**`, `.claude/**`,
  `CLAUDE.md`, rulesets. Everything else waits for the user to review and merge.
- Unattended milestone runs follow [ADR 0030](docs/decisions/0030-milestone-runs.md) and the `milestone-run` skill,
  which the user starts.

## Subagents: always pick the model, and say which one and why in one line
- **haiku**: mechanical lookups and listings (versions, file inventories, counts).
- **sonnet**: reading and summarizing code (the default for survey work), writing tests, mechanical migrations.
- **opus**: only where judgment matters: architecture, security, conflicting evidence, final reviews.

Prefer the project agents in `.claude/agents/` (explorer, reviewer, test-writer, migrator, scout), which set their
own model. Never leave any other subagent on the default model (built-in Explore would run on Opus). Ask for summaries
that hold only what you need to act on (findings with `path:line`), not file contents. Effort: reviewer `high` by
default, `xhigh` for auth, sync, data isolation, security and whole-branch reviews; test-writer `high` for sync and data.

## Token discipline
- Skip `node_modules/`, lockfiles (note versions only), `client/dist/` and assets.
- Read narrowly: tree, manifests, entry points, then targeted files.
- Git history was mined once (2026-12-02) into PRODUCT.md and the ADRs. Don't mine it again unless the user asks.
- Never read, print or log `.env` values. Refer to variables by name only.

## Where knowledge goes ([ADR 0015](docs/decisions/0015-knowledge-in-repo.md))
- Keep project knowledge in the repo, never in auto memory, which doesn't reach cloud sessions.
- When the user corrects you or a lesson recurs, record it in the narrowest place: a nested `CLAUDE.md` for one area
  (`test/api/`, `test/e2e/`), `.claude/rules/*.md` with `paths:` for file-type conventions, a skill for a repeatable
  procedure, an ADR in `docs/decisions/` for a decision.
- Keep this file under 100 lines. At the end of each milestone, ask the user to run `/doctor prompt-audit` (Claude
  can't), then audit CLAUDE.md, `.claude/` and `docs/` yourself and prune stale or conflicting instructions.

## Repo layout
npm workspaces `server/`, `client/` and `shared/`, all TypeScript (strict, no JS in `client/src`).
- Shared (`shared/src/`): the Zod API contract (`contract.ts`, `endpoints.ts`), sync schemas (`sync.ts`), the HLC (`hlc.ts`).
- Server: `server/server.ts` (entry: `.env`, MongoDB, listen); `server/app.ts` (`createApp`, imported by tests);
  `route()` (`server/route.ts`) mounts `server/routes/`; also `sync/`, `models/`, `auth.ts` (Better Auth, `/api/auth/*`).
- Client (`client/`, Vite + React): `src/data/` Dexie data layer (the only code touching IndexedDB); `src/sync/`;
  `src/api/` contract and auth clients; `src/contexts/`; `src/containers/*` pages (`*.container.tsx` + presentational
  component); `src/components/*` shared UI; `src/style/` SCSS.
- Docs: `docs/` (spec, product, roadmap, status, decisions). Tests: `test/api`, `test/e2e`, `shared/test`,
  `client/test/unit` (incl. `data/`, `sync/`), `client/test/component`.

## Commands (see README "Getting started" and "Testing")
- Install: `npm ci` (one root lockfile for every workspace).
- `npm run dev`: API on :5000 (`node --watch`) and the Vite dev server on :3000, which proxies `/api` to it.
- `npm run client-build` (to `client/dist`), then production mode in PowerShell: `$env:NODE_ENV='production'; npm start`.
- `node scripts/smoke.mjs`: API smoke test against a running server (`BASE_URL`, default :5000); it cleans up after itself.
- `npm run lint` (ESLint in every workspace, then stylelint; fails on any warning) and `npm run typecheck`.
- Tests (Vitest, no `.env`): `npm test` (projects api, shared, unit, data, component), `npm run test:api`,
  `npm run client-test` (unit, data), all via `scripts/vitest.mjs` (a Windows drive-letter fix). Expected-fail tests
  use `it.fails("#<n>: …")`. Test titles cite their spec ID: `it("M-6: …")`.
- End-to-end: `npm run client-build`, then `npm run test:e2e` (Playwright, Chromium; first run `npx playwright install
  --only-shell chromium`). Never run `test:e2e:ui`/`:debug` (user-only; they block).
- Prettier has no root config: run `npx prettier --config client/.prettierrc.js` on the code files you changed only.
  Never on docs: they don't follow its markdown style.
- Root `.env` needs `MONGO_URI`, `BETTER_AUTH_SECRET` (32+ characters) and `APP_URL` (optional: `PORT`, `NODE_ENV`,
  `LOG_LEVEL`, `TRUST_PROXY_HOPS`).

## Environment
Windows with PowerShell 5.1 (no `&&`) and Git Bash. Node 26.14, npm 11, gh 2.106. No Docker.
- Worktrees and any other scratch folders: create them by hand, only in the project's parent folder
  (`C:/Users/sebst/Dev/PROJECTS/`, e.g. `../wo-<name>`), never directly under `C:/` or elsewhere (the Agent tool's
  `isolation: "worktree"` fails on the drive-letter case). Push from one with `git push origin <branch>`: the push
  guard reads the main checkout's branch. Remove one with `git worktree remove ../wo-<name>`, then `git worktree prune`.
- Background dev servers can leave node children on :3000/:5000/:5055 that also lock a worktree; end them by PID.

## Conventions
- Branch prefixes: `feat/`, `fix/`, `chore/`, `docs/`, `test/`, followed by a short kebab-case name. One concern per PR.
- Conventional Commits (`feat: …`, `fix: …`, `docs: …`). PRs are squash-merged; rebase-merge only for an integration
  branch made of reviewed sub-PRs, and only by the user (ADR 0029).
- Every PR description says what changed, why, and how it was verified (commands and results).
