# Workout Optimizer

Local-first workout tracker PWA (Express + MongoDB API, React single-page app, TypeScript), revived from a 2020
prototype into a production-quality, open-source (MIT) portfolio product. One developer; Claude orchestrates.

## Start every session
1. [docs/STATUS.md](docs/STATUS.md) names the current milestone and its epic, whose issue holds the plan, progress
   and next step. Open decisions: issues labelled `needs-decision`. Work on that milestone unless told otherwise; its
   outline is in [docs/ROADMAP.md](docs/ROADMAP.md) (`grep -n '^## '`, then Read with an offset).
2. Read the [docs/spec/](docs/spec/README.md) file for the area you touch (requirement IDs; domain terms in `general.md`).
3. As needed: [docs/PRODUCT.md](docs/PRODUCT.md) (intent, scope), [docs/decisions/](docs/decisions/README.md) (ADRs).
   `docs/LOG.md` and `docs/ROADMAP-ARCHIVE.md` are frozen history: grep them only when a past change matters.

The user is the source of intent, recorded in docs/spec/. When code, tests or docs disagree with the spec, the spec wins. When it is silent, ask the user; don't infer intent from code, which shows only what exists.

## Standing rules
- Never commit or push to `main`: work goes through feature branches and PRs, squash-merged
  ([ADR 0029](docs/decisions/0029-merge-methods.md)). The `main` ruleset requires a PR and `ci-pass`;
  `.claude/hooks/guard.mjs` blocks pushes to `main` and force-pushes.
- Ask before spending money, creating accounts or hosted resources on outside services (cloud, hosting, SaaS), or
  rewriting git history. Issues, labels, milestones and comments in this repo are routine.
- Verify with commands before calling anything done. Live state goes on GitHub (epic, issues, PRs), not into docs;
  forced or surprising things go in the PR description.
- Propose automation techniques, tools and platforms with why they fit, their cost (tokens or money) and what to
  watch. Start simple. Install nothing without approval (an approved plan that names a dependency counts).

## Autonomy ([ADR 0011](docs/decisions/0011-agent-autonomy.md))
- Allowed without asking: branches, worktrees, commits, pushing feature branches, PRs; `npm ci`, builds, tests;
  subagents.
- You may squash-merge a PR into `main` yourself (`gh pr merge <n> --squash --match-head-commit <sha>`) once `ci-pass`
  is green and the reviewer approves, unless it touches `.claude/**`, `.github/**`, any `CLAUDE.md`, `docs/spec/**` or
  `docs/decisions/**` (or the agent and secret-scan config): the user merges those. The guard checks.

## Subagents
Always pick the model, and say which and why in one line: **haiku** for mechanical lookups and listings; **sonnet**
for reading and summarizing code (the default for surveys), tests and mechanical migrations; **opus** only where
judgment matters (architecture, security, conflicting evidence, final reviews). Prefer the project agents in
`.claude/agents/`, which set their own model; never leave another subagent on the default (built-in Explore would run
on Opus). Ask for findings with `path:line`, not file contents. Effort: reviewer `high` by default, `xhigh` for auth,
sync, data isolation, security and whole-branch reviews; test-writer `high` for sync and data.

## Token discipline
- Skip `node_modules/`, lockfiles (note versions only), `client/dist/` and assets. Read narrowly: tree, manifests,
  entry points, then targeted files.
- Git history was mined once (2026-12-02) into PRODUCT.md and the ADRs; don't mine it again unless asked.
- Never read, print or log `.env` values; refer to variables by name only.

## Where knowledge goes
In the repo, never in auto memory. When corrected or a lesson recurs, record it in the narrowest place that acts on it
([ADR 0015](docs/decisions/0015-knowledge-in-repo.md)). Keep this file under 100 lines.

## Repo layout
npm workspaces `server/`, `client/` and `shared/`, all TypeScript (strict, no JS in `client/src`).
- Shared (`shared/src/`): the Zod API contract (`contract.ts`, `endpoints.ts`), sync schemas (`sync.ts`), the HLC (`hlc.ts`).
- Server (`server/`): Express API; its layout, `.env` variables and run modes are in `.claude/rules/server.md`.
- Client (`client/src/`, Vite + React): `data/` Dexie layer (the only code touching IndexedDB); `sync/`; `api/`
  contract and auth clients; `contexts/`; `containers/*` pages (`*.container.tsx` + a presentational component);
  `components/*` shared UI; `style/` SCSS.
- Tests: `test/api`, `test/e2e`, `shared/test`, `client/test/unit` (incl. `data/`, `sync/`), `client/test/component`.

## Commands (see README "Getting started" and "Testing")
- `npm ci` (one root lockfile). `npm run dev`: API on :5000 (`node --watch`) and the Vite dev server on :3000, which
  proxies `/api` to it.
- `npm run lint` (ESLint in every workspace, then stylelint; fails on any warning) and `npm run typecheck`.
- `npm test`: every Vitest project, no `.env` needed (more in `.claude/rules/tests.md`). End-to-end: `npm run
  client-build`, then `npm run test:e2e` (see `test/e2e/CLAUDE.md`). Never run `test:e2e:ui`/`:debug` (user-only;
  they block).
- Prettier: `npx prettier --config client/.prettierrc.js` on the code files you changed only (no root config). Never
  on docs: they don't follow its markdown style.

## Environment
Windows with PowerShell 5.1 (no `&&`) and Git Bash. Node 26.14, npm 11, gh 2.106. No Docker.
- Worktrees and other scratch folders go only in the project's parent folder, by hand (`../wo-<name>`; the Agent
  tool's `isolation: "worktree"` fails on the drive letter). Push from one with `git push origin <branch>` (the push
  guard reads the session's directory, normally the main checkout). Remove it with `git worktree remove ../wo-<name>`,
  then `git worktree prune`.
- Background dev servers can leave node children on :3000/:5000/:5055 that also lock a worktree; end them by PID.

## Conventions
- Branches `feat/`, `fix/`, `chore/`, `docs/`, `test/` plus a short kebab-case name; one concern per PR. Conventional
  Commits. Rebase-merge only for an integration branch of reviewed sub-PRs, and only by the user (ADR 0029).
- Every PR description says what changed, why, and how it was verified (commands and results).
