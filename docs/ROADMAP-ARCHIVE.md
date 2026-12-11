# Roadmap archive

**History only, no new entries; closed milestones live in their epic.** Frozen on 2026-12-11, after M4a
([ADR 0015](decisions/0015-knowledge-in-repo.md)).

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

## M3: Stack decisions, made together
Choose the stack for the migration: one ADR for each of 12 choices, decided with the user, then split M4 into ordered
issues. Governed by [ADR 0008](decisions/0008-evolve-in-place-typescript.md): a replacement must cite evidence from M2
or a spike. Epic: #27.

**Mode:** a single attended Opus session, deciding in 4 rounds.
- Research runs in the background: three `general-purpose` agents on Sonnet write briefs, and the scout (Haiku)
  looks up versions.
- Spike A (sync) is certain. Spike B (toolchain) runs only if the research flags a risk. Each runs in a throwaway
  worktree.
- The reviewer agent (Opus) checks the 12 ADRs for consistency before the M4 split.

**Rules:**
- Claude brings the research and one recommendation per ADR, and the user decides in chat.
  - The ADRs are written as Accepted, in one docs PR per round.
  - Claude merges each PR once it is green ([ADR 0011](decisions/0011-agent-autonomy.md)).
- When the evidence is close, lean to mainstream, widely known tools on current versions (user decision, 2026-12-03).
- Every replacement cites evidence: an M2 test or issue, a dated source, or a spike result. Keeping the current tool
  needs only "nothing clears the bar".
- ADRs follow the 0001–0015 format, are numbered 0016–0027 in round order, and stay short. Research evidence goes in
  the ADRs, not in separate files.
- These are folded into other ADRs, with no ADR of their own:
  - the package manager, the validation library, and lint and format: the TypeScript ADR;
  - the data model (entities that replace the JSON strings, ids, sync metadata, room for an entitlements field): the
    database ADR;
  - the API contract: the server framework ADR.
- No app code changes in M3.
  - Spikes run in worktrees at `C:/…` paths and are never pushed.
  - Each spike's packages are listed for the user's approval before it starts.
- If the database ADR changes the test or dev database, ADR 0014 is marked superseded. ADR 0009 gets a dated note if
  the database host constrains the region.
- After each round, STATUS records the current round.

1. Detail this milestone and mirror it as GitHub issues (#73–#79).
2. Research (in the background during round 1). Each brief is at most 700 words, with options tables, risks and
   dated sources:
   - R1: sync, client storage, the database and its host, the test database, data access.
   - R2: the server framework, validation and the API contract, auth, the TypeScript toolchain.
   - R3: Vite, React 19 compatibility, the router, state, PWA, design tokens.
   - The scout lists the npm version, date, licence and peer dependencies of every candidate.
3. Round 1, foundations (#73), covering four ADRs:
   - TypeScript and the monorepo layout with shared schemas;
   - Vite;
   - React 19;
   - the test stack. It records that M2 chose Vitest for the client unit tests (#45). The user may also settle
     STATUS's open test-writer flag here.
4. Round 2, data (#74), informed by spike A (#75), covering three ADRs:
   - the sync strategy;
   - the database, its free host and the data model;
   - state and data fetching.
5. Round 3, server (#76), covering two ADRs:
   - the server framework, with the API contract;
   - auth.
6. Round 4, client shape (#77), covering three ADRs:
   - the router;
   - PWA tooling;
   - the styling-token contract.
7. Split M4 (#78):
   - The reviewer agent reads ADRs 0016–0027 and PRODUCT.md and reports conflicts, which Claude fixes.
   - The user and Claude agree on the order. Each step gets one issue under the M4 milestone, with:
     - its ADR, scope, "blocked by" and done condition;
     - a suggested mode;
     - the issues it closes and the expected-fail tests it flips.
   - Every open M4 issue (#32–#38, #40–#44, #46, #54, #65, #66) is mapped to a step, or marked superseded by one.
   - Epic #28 gets the ordered checklist, and the M4 outline below links to it.
8. Close-out (#79):
   - Update the ADR index, PRODUCT.md (if intent changed), STATUS and LOG.
   - Move this section to the archive.
   - The user runs the prompt audit.

**Spike A, sync (#75):** Claude writes the spec, and a Sonnet subagent builds it in `C:/wo-spike-sync` against the
leading database's in-memory engine. It runs Vitest scenarios with two headless clients:
1. edits made offline on A, then a pull on B;
2. A and B edit different fields on the same day;
3. both edit the same field: one deterministic winner;
4. a delete against an edit;
5. a retried push is idempotent;
6. clock skew between devices.

It reports pass or fail for each scenario, the lines of code and the packages it added. If R1 finds a viable free sync
engine, the same scenarios run against it, timeboxed.

**Spike B, toolchain (only if R2 or R3 flags a risk):** in `C:/wo-spike-toolchain`:
- the current client on Vite and React 19, run against the existing unit and e2e suites;
- npm workspaces with one shared TS package, imported by both the client and the server.

**Done when:**
- ADRs 0016–0027 are Accepted and listed in the ADR index, and each replacement cites its evidence.
- `ci-pass` is green on every M3 PR.
- The M4 milestone holds the ordered step issues, every open M4 bug and security issue is mapped to one, and epic
  #28 has the checklist.
- No spike worktree or branch is left, locally or on the remote.

## M4: Migration (outline)
Follow the M3 ADRs, in small PRs, keeping M2's tests green at every step. Scope:
- Security fixes and known bugs.
- A structured data model, replacing the JSON-string fields.
- Removing dead code: Heroku scripts, the `config` package, enzyme, the service worker file.

Design tokens moved to M4b ([ADR 0027](decisions/0027-styling-plain-css-tokens-after-m4.md)).

The ordered steps are issues #87–#98, listed in epic #28. They were agreed with the user in M3. Every open M4 issue is
mapped to the step that closes it.

**Done when:**
1. #87–#98 are merged into `m4`, the epic is ticked, and the user has merged `m4` → `main` with CI green on `main`.
2. On `main`, one root `npm ci`, then `npm run typecheck` (strict, `allowJs` off, every workspace), `npm run lint`,
   `npm test`, `npm run client-build` and `npm run test:e2e` pass, locally and in CI.
3. Every M4 bug and security issue (#32–#44, #46, #54, #65, #66) is closed with a pinning test or a retirement note.
   No expected-fail test remains except the axe colour-contrast ones labelled for M4b.
4. `node scripts/smoke.mjs` passes against `npm run dev` on the new auth and sync.
5. No `.js`/`.jsx` in `client/src`; the route inventory lists only the new endpoints; lint forbids a non-literal
   `RegExp`.
6. `npm audit --omit=dev --audit-level=high` reports nothing, or each remaining finding has an issue saying why.

**Mode** ([ADR 0028](decisions/0028-m4-integration-branch.md)):
- An unattended run in auto mode. Step PRs go into the integration branch `m4`, and Claude merges each one when
  `ci-pass` is green, the reviewer agent approves, and no guardrail file changed.
- The user merges `m4` → `main` once, at the end.
- Steps run sequentially, in two sessions: steps 1–6, then 7–12. Between them sits one planned stop, where the user
  approves the step 7 contract shape and the sync wire format.
- Runbook: the `m4-run` skill. Subagents:
  - migrator (Sonnet) for upgrades;
  - test-writer (Sonnet) for tests;
  - reviewer (Opus) on every step PR.

## M4a: Spec alignment
Epic: #165. Align the app, its tests and its docs with the functional spec in [docs/spec/](spec/README.md), which is
the source of truth for behaviour. M4 flattened an entry's list of lines into one record and made Done a program param
(see LOG.md, 2026-12-05). It comes before M4b, because M4b restyles these components and needs tokens for the planned
and done states, and before M5, because real data would need migrations.

PRs, in order:
1. #158 ADR 0032, the entry model: lines with a built-in Done, a level that is planned or done, "no level" as `null`, a
   level snapshot with the level's id, empty entries never stored, and details and level as independent systems. The
   user merges it.
2. #159 The renames agreed in [general.md](spec/general.md#naming), everywhere, including the wire format and stored
   names. Mechanical (migrator); no change in behaviour.
3. #160 Acceptance tests, test-first: one per spec ID, cited in the title (`it("M-6: …")`), expected to fail
   (`it.fails("#<issue>: …")`) until the PR that builds it.
4. #161 The schema, server, sync and Dexie data layer. Closes #128.
5. #162 The Entry modal, the tracker display and Duplicate.
6. #163 The protocol editor: Add target, the target and protocol delete dialogs, and hidden targets.
7. #164 Clean-up: obsolete tests, test titles, and the docs that still describe the old model.

No data is migrated: there is no production data before M5, Dexie gets a version bump, and the dev database is
replaced.

**Done when:**
- Every spec-ID acceptance test passes, and no `it.fails` for M4a's issues is left.
- No test asserts behaviour the spec contradicts.
- The old names (`LogEntry`, `fieldId`, `isIncognito`, "Use offline", an entry's `params`) are gone from code and
  tests.
- The e2e journeys are green in CI.

**Mode:** #158 in an attended session. Then #159–#164 as a milestone run ([ADR 0030](decisions/0030-milestone-runs.md)),
with planned stops after #159 and after #161. Reviewer at `xhigh` for #159 and #161, `high` for the others.
