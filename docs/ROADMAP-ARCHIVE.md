# Roadmap archive

The detailed plans of closed milestones, moved here from [ROADMAP.md](ROADMAP.md) when each one closed. They are kept
unchanged. Where they mention the STATUS log, that log now lives in [LOG.md](LOG.md); outcomes are recorded there.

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

## M2: Characterization tests
Pin down today's behaviour, quirks included, so the M3/M4 migration can be checked against it.

**Mode:** a single attended local session. Medium token cost.
- Claude orchestrates and writes the app split and the test harness.
- test-writer subagents (Sonnet) write the bulk of the tests, at most 2 at a time, each in its own worktree once the
  harness exists.
- The reviewer agent (Opus) checks PRs 1, 2 and 4.
- CI is watched with a background `gh pr checks --watch`. `/loop` is tried once, on the end-to-end CI PR, with an end
  condition: `ci-pass` green on a run with cache hits, or stop after 4 failed runs.

Why not the earlier plan, a cloud session for the API tests and a worktree for the end-to-end tests? It costs about 30%
more tokens:
- Each extra session cold-starts at about 50–80k tokens.
- The cloud session would need Node 26 and network access to MongoDB's binary host.
- Both tracks add devDependencies, so lockfile conflicts are certain.
- It would save an hour or two, while the user's review of PRs 1, 2 and 4 is the real bottleneck.

**Rule:**
- Tests pin what the code does today, not what it should do.
- The only production-code change is step 2. Nothing is fixed in M2.
- Every open `bug` and `security` issue gets an expected-fail test whose name starts with the issue number and that
  links the issue (Vitest `it.fails`, Playwright `test.fail()`). It sits beside a passing test that pins today's
  behaviour. When a fix lands, the expected-fail test turns red, and the fix flips it.
- If an issue's claim doesn't reproduce, comment on the issue instead of writing a test for it.
- A newly found bug gets an issue (M4) and an expected-fail test.
- New devDependencies approved by this plan: `vitest`, `supertest`, `mongodb-memory-server` and `@playwright/test`.
  Anything else needs approval.

1. Detail this milestone and mirror it as GitHub issues (#22–#26, #45 and #57).
2. Split building the app from connecting and listening (#26):
   - `server/app.js` builds and exports the app: middleware, `strictQuery: false`, routes, and the production static
     files and SPA fallback.
   - `server.js` loads `.env`, connects to MongoDB and listens, with the same log lines.
   - Check that requiring `server/app.js` exits at once, with no port or connection opened, and that
     `node scripts/smoke.mjs` passes against `npm run dev` and production mode.
3. Test harness and API tests (#22):
   - Vitest with two projects in `vitest.config.mjs`:
     - `api`: `test/api/`.
     - `unit`: `client/test/unit/`, outside `client/src` so CRA's Jest never picks it up.

     `npm test` runs both.
   - mongodb-memory-server, started once per run. The MongoDB version is pinned in the root `package.json`
     (7.0, the newest server that Mongoose 6's driver supports), and each test file uses its own database.
   - supertest, called through one helper that builds the app. That helper is the only file that knows how the app is
     made, so a new server framework in M4 changes one file.
   - One `describe` per endpoint, 19 in all (listed in #22), plus a route-inventory test that fails when the app's route
     table and the tested list differ.
   - Status codes, bodies and messages are pinned, including:
     - the 404 from `/api/programs/public` when no program is public;
     - Mongoose 6 dropping `undefined` keys on update: `/api/program/update` and `PUT /api/programs-list` without a
       field leave it unchanged.
   - Expected-fail tests for #32–#41. For #38, the real `server.js` runs in a child process, and the test checks that one
     bad request kills it.
   - #45: client tests move to Vitest. Fixing Jest 27 under CRA would mean porting every test again when CRA goes in M4.
     - Delete the broken `client/src/containers/app/app.test.js`.
     - `npm run client-test` runs the `unit` project.
     - `setupTests.js` and enzyme stay until M4 removes them.

     This pre-empts M3's test-stack ADR a little; that ADR should note it.
   - CI: a `test` job under `ci-pass`, with the MongoDB binary cached (keyed on OS and the pinned version).
4. Client unit tests (#24), in `client/test/unit/`:
   - Utilities: `log.utils`, `programs.utils`, `programs-list.utils`, `state/utils`, `utils/array` and the tracker's
     `entry.utils`.
   - The log reducer.
   - Expected-fail tests:
     - #42: the thunk, with axios mocked.
     - #43: the reducer.
     - #44: request URLs without a leading slash.
5. End-to-end tests (#23):
   - Playwright (Chromium only) against a production build of the client, served by `server.js` and backed by
     mongodb-memory-server. `test/e2e/server.mjs` starts both on port 5055. No `.env` or secrets are needed.
   - The 5 flows:
     - local mode;
     - sign up, sync and reload (a second browser that logs in sees the entry);
     - program editing;
     - publish and browse;
     - logout.

     Plus an expected-fail test for #54.
   - The app has no test ids, and M2 adds none. Selectors live only in page objects under `test/e2e/pages/`, and the specs
     speak in user terms, so the client rewrite only changes the page objects.
   - CI: an `e2e` job under `ci-pass`, with the Playwright browser and the MongoDB binary cached. The report is uploaded
     on failure.
6. Close-out (#57):
   - Each issue #32–#44 and #54 links its expected-fail test (#25).
   - CLAUDE.md's Commands and the README list the test commands.
   - STATUS is updated.
   - The prompt audit runs.

**Done when:**
- `npm test` exits 0 on Windows and in CI, covering all 19 endpoints and the route inventory.
- Every open bug and security issue (#32–#44, #54) has an expected-fail test that names and links it, and the issue
  links back.
- `npm run test:e2e` passes the 5 flows against a production build with no `.env`, locally and in CI.
- `npm run client-test` exits 0, and #45 is closed.
- `node scripts/smoke.mjs` still passes against `npm run dev` and production mode.
- CI is green on `main` with `test` and `e2e` under `ci-pass`. The whole run finishes in under about 6 minutes, and a
  rerun shows cache hits for the MongoDB binary and the browser.
