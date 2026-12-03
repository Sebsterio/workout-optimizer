# Roadmap

Every milestone has a verifiable done condition and a suggested execution mode. M0 and M1 are detailed; the later
milestones are outlines, to be detailed when each one starts. Track progress in [STATUS.md](STATUS.md).

**Every milestone's done condition also includes:**
- `/doctor prompt-audit` has been run (by the user; Claude can't invoke built-in commands) and Claude has audited the
  instructions.
- Stale or conflicting instructions are pruned from CLAUDE.md files, `.claude/rules`, skills and agents.
- docs/STATUS.md is updated.

## Execution modes
Start simple: use a single session unless a mode below clearly fits better. On Max 5x, run at most 2–3 parallel tracks,
and use Opus only for judgment.

| Mode | Fits when | Token cost | Watch |
|---|---|---|---|
| Single session | Sequential work, outward-facing steps, debugging | Baseline | Context growth: start a fresh session per milestone |
| Subagents | Broad reading or research that only needs a summary | Each starts cold; cheap on haiku/sonnet | Pick the model every time; cap summary length |
| Worktrees | 2–3 independent tracks in parallel on this machine | About one session per track | `npm ci` per worktree, port clashes (set `PORT`), merge conflicts |
| Cloud session | Long, self-contained tasks that need no local secrets | About one session; runs off your machine | No access to the local `.env` or DB; needs a setup step; results arrive as a pushed branch or PR |
| `/loop` | Polling, or iterating until checks are green | One turn per tick | Set an end condition and stop when it's met |
| `/batch` | One mechanical change across many files | Highest: many parallel agents | Use only once tests exist; review the PRs in small groups; check that your Claude Code version has it |
| Scheduled cloud task | Recurring jobs, such as a weekly dependency digest | Per run | Keep the output small; it never merges anything |

## M0: Safety net and guardrails
**Mode:** a single attended session. Many steps are outward-facing and need the user's approval. Low token cost.

1. Push `chore/discovery` and open a PR; the user merges it. This also publishes the 2 local master commits that
   aren't on GitHub yet.
2. Housekeeping ([ADR 0012](decisions/0012-repo-housekeeping-and-secrets.md)):
   - Tag `archive/theme-js-2024` at 520de02 and `archive/glass-ui-2024` at b87cd1e, verify both, and push the tags.
   - Delete the branches `refactor-design-system`, `temp/styles` and `setup-agents`, plus the 3 remote `dependabot/*`
     branches.
   - Rename `master` to `main` and fix local tracking.
3. Secrets:
   - The user rotates `JWT_SECRET` by hand.
   - The old Atlas cluster is deleted, or its password rotated, and a new free dev database is created (needed for M1).
   - Enable GitHub secret scanning and push protection.
   - Add a gitleaks CI job that scans the full history. (The 2020 file in 951ac44 matched no gitleaks rule, so no
     allowlist was needed.)
   - Add `.env.example` files listing variable names only, tighten `.gitignore`, and remove the email address from
     `client/package.json`.
4. CI skeleton: add `.github/workflows/ci.yml` with a gitleaks job and an aggregate `ci-pass` job. `ci-pass` is the
   only required check, so later milestones can add jobs under it without changing the ruleset. Turn on Dependabot
   security alerts only; version-update PRs wait until after M4.
5. Ruleset on `main`:
   - Require a PR, with 0 approvals (a solo developer can't approve their own PR).
   - Require the `ci-pass` check.
   - Block force-pushes and branch deletion, and require linear history.
   - Repo settings: allow squash merge only, and delete head branches automatically after merge.
6. Claude guardrails:
   - `.claude/settings.json` with permission rules.
   - A PreToolUse hook that blocks pushes to `main`/`master` and force-pushes.
   - Subagents in `.claude/agents/`: explorer (sonnet, low effort), reviewer (opus, high), test-writer (sonnet, medium),
     migrator (sonnet, medium), and an optional scout (haiku, low) for listings.
   - A PR template with a "Verification" section.
7. GitHub Milestones and Issues that mirror this roadmap: detailed issues for M0–M2, one epic issue for each later
   milestone. Move the known issues listed in STATUS.md into GitHub issues.
8. Upgrade gh (`winget upgrade --id GitHub.cli`), with the user's approval.

**Done when:**
- `gh api repos/Sebsterio/workout-optimizer` shows `default_branch=main`, secret scanning and push protection enabled,
  squash merge only, and `delete_branch_on_merge=true`.
- `gh api repos/Sebsterio/workout-optimizer/rulesets` shows an active ruleset on the default branch with: PRs required,
  the `ci-pass` check required, force-pushes blocked and deletion blocked.
- `git ls-remote --heads origin` shows only `main` and open PR branches, and both archive tags are on the remote.
- CI is green on the M0 PR: the gitleaks full-history scan and `ci-pass`.
- In a new session, `/agents` lists the project agents, and the hook blocks `git push origin HEAD:main` before it
  reaches the network.

## M1: Install, build and run locally, no optional upgrades
**Mode:** a single attended session. It needs the local `.env` and database, and debugging installs is iterative.
Low to medium token cost.

**Rule:** change only what blocks install, build or run. Each forced change gets a line in the STATUS log with the
error that forced it. No refactors, no security fixes (those are M4 and M6), and no Heroku cleanup. A minimal version
bump of any dependency is pre-approved when it clears a confirmed blocker (user decision, 2026-12-03); new packages
still need approval.

1. Check that `MONGO_URI` points at the dev database created in M0 (#13) and connects, without writing anything
   ([ADR 0014](decisions/0014-local-dev-database.md)). The old 2020 cluster was deleted or re-passworded.
2. Pin Node 26 (`.nvmrc` and `engines`), then run `npm ci` and `npm ci --prefix client`. Likely blockers, to confirm
   rather than fix in advance:
   - Mongoose 5 and the mongodb 3.x driver on Node 23 or later, which removed the `util.is*` APIs. The fix would be
     the lowest Mongoose version that runs.
   - Create React App 5, with jest 27 and eslint 8, on Node 26.
   - The `ESLINT_USE_FLAT_CONFIG` setting.
3. Make `npm run dev` work on Windows (concurrently and nodemon). Also make `npm run client-build` and production mode
   work (`$env:NODE_ENV='production'; npm start`). Document these commands rather than adding cross-env.
4. Smoke test:
   - Write `scripts/smoke.mjs` (plain Node, no new dependencies): register, log in, create a log, add an entry, then
     check that sync returns the entry.
   - Check by hand in the browser: local mode, program editing, and publish/browse. Attach a screenshot to the PR.
5. Add a Windows-first "Getting started" section to the README. Record the `npm audit` and `npm outdated` counts in
   STATUS; don't fix them.
6. CI: add an `install-build` job (`npm ci` and the client build) under `ci-pass`.

**Done when:**
- On a clean clone with Node 26, `npm ci; npm ci --prefix client; npm run client-build` exits 0.
- With `npm run dev` running, `GET /api/programs/public` returns 200 and the tracker renders at :3000.
- `node scripts/smoke.mjs` exits 0.
- Production mode serves the built client at :5000.
- `install-build` is green in CI.
- STATUS lists every forced change.

## M2: Characterization tests (outline)
Pin down current behaviour so later migrations can be checked against it.
- API tests: Vitest, supertest and mongodb-memory-server, covering every endpoint.
- Playwright end-to-end tests for 5 core flows: local mode; sign up, sync and reload; program editing; publish and
  browse; logout. These tests survive the client rewrite.
- Unit tests for pure logic: log, entry and program utilities.
- Known bugs and security holes are captured as expected-fail tests linked to issues.
- Minimal code change: separate building the app from listening and connecting to the database.

**Done when:** every endpoint is covered, the 5 end-to-end flows pass, and CI is green in under about 6 minutes.

**Mode:** two parallel tracks with the test-writer agent: API tests in a **cloud session** (they need no secrets) and
end-to-end tests in a local **worktree**. This is the first use of `/loop`, to watch CI.

## M3: Stack decisions, made together (outline)
One ADR for each of these:
- TypeScript and the monorepo layout, with schemas shared between client and server
- Vite
- React 19
- the router
- state and data fetching
- the sync strategy
- the database and its free host
- the server framework
- auth
- the styling-token contract
- the test stack
- PWA tooling

Governed by [ADR 0008](decisions/0008-evolve-in-place-typescript.md).

**Done when:** the user has accepted the ADRs and M4 is split into ordered issues.

**Mode:** one Opus session for the judgment calls, with Sonnet research subagents and 1–2 spikes in throwaway worktrees.

## M4: Migration (outline)
Follow the M3 ADRs, in small PRs, keeping M2's tests green at every step. Scope:
- Security fixes and known bugs.
- A structured data model, replacing the JSON-string fields.
- Design tokens with 2–3 presets.
- Removing dead code: Heroku scripts, the `config` package, enzyme, the service worker file.

**Done when:** the ported tests are green, strict type checking passes, and the security issues are closed.

**Mode:** `/batch` or worktrees with the migrator agent; the reviewer agent on each PR; `/loop` for CI.

## M5: CI/CD and hosting (outline)
- A Dockerfile, deployed to Cloud Run for production ([ADR 0009](decisions/0009-hosting-cloud-run.md)).
- PR previews as tagged revisions, each with a throwaway database ([ADR 0010](decisions/0010-cicd-previews-no-staging.md)).
- GitHub Actions authenticating to Google Cloud via OIDC, with no stored keys.
- A $1 budget alert, Secret Manager, a health check, free-tier error tracking, and a backup plan.

**Done when:** merging to `main` deploys, every PR gets a preview URL that is cleaned up when it closes, and the bill
is $0.

**Mode:** an attended session for accounts and billing, then `/loop` for pipeline fixes.

## M6: v1 features (outline)
- Multi-device sync correctness, with conflict tests.
- Basic statistics.
- A hardened public library.
- An offline, installable PWA.
- Account deletion that removes the user's data.
- A privacy policy.
- Accessibility and performance budgets, enforced with Lighthouse CI.
- Monetization seams ([PRODUCT.md](PRODUCT.md#monetization-readiness-constraints-not-features)).

**Done when:** each feature's acceptance tests pass in CI and the Lighthouse thresholds are met.

**Mode:** one issue per feature, in parallel worktrees or cloud sessions, with the reviewer agent on each PR.

## M7: v1 release (outline)
- Decide on a domain (needs budget approval).
- README with a demo link and screenshots.
- CHANGELOG and a v1.0.0 tag.
- A portfolio case study.

**Done when:** the public URL is live, the demo link works, and v1.0.0 is tagged.

## Later
- **M8: Theme editor and user themes.** Salvage from `archive/theme-js-2024` (see PRODUCT.md, Theming).
- **M9: Monetization.** Ads or paid sync, decided from usage data.
- **Ongoing:** a weekly scheduled cloud task that produces a dependency and security digest, and Dependabot
  version updates after M4.
