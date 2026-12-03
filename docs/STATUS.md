# Status

Last updated: 2026-12-03

## Current state
- **Milestone:** M1 done (2026-12-03). M2 started (2026-12-03); its plan is in
  [ROADMAP.md](ROADMAP.md#m2-characterization-tests).
- **Build:** on Node 26.14, `npm ci`, `npm ci --prefix client` and `npm run client-build` pass, locally and in CI
  (`install-build`). `npm run dev` and production mode run, and `node scripts/smoke.mjs` passes against both. Client
  lint (ESLint and stylelint) is clean. `npm run client-test` fails to run: Jest 27 can't parse axios 1.x's ESM entry
  (#45, M2). There are no working automated tests.
- **Dependency debt** (recorded, not fixed; M4): `npm audit` reports 17 in the root (4 low, 2 moderate, 10 high,
  1 critical) and 79 in the client (14 low, 18 moderate, 42 high, 5 critical). `npm outdated` lists 12 root packages
  (7 a major version behind) and 25 client packages (18 a major behind).
- **Repo:**
  - Public on GitHub, MIT license. Default branch is `main` (renamed from `master`).
  - Tags on the remote: `archive/theme-js-2024` (520de02), `archive/glass-ui-2024` (b87cd1e), `legacy-2020` (98af34e).
- **Secrets:** no live credentials in history. The old `config/default.json` in commit 951ac44 was treated as exposed;
  `JWT_SECRET` is rotated and the old database deleted or re-passworded
  ([ADR 0012](decisions/0012-repo-housekeeping-and-secrets.md)).
- **Local environment:** the root `.env` holds `MONGO_URI` and `JWT_SECRET`; `client/.env` holds `ESLINT_USE_FLAT_CONFIG`,
  which nothing needs. Values were not read. `MONGO_URI` connects to the new dev database (#16), whose URI names no database, so data goes to
  the default `test` database.

## Next step
M2 step 2 (#26): split building the app from connecting and listening, then the test harness and API tests (#22).

## Known issues
Tracked on GitHub: [bugs](https://github.com/Sebsterio/workout-optimizer/issues?q=is%3Aopen+label%3Abug) and
[security](https://github.com/Sebsterio/workout-optimizer/issues?q=is%3Aopen+label%3Asecurity) issues. Security issues
must be fixed before any public deploy.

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
  - Guardrails PR #12 merged through the new ruleset.
  - Created labels (`security`, `chore`, `epic`), milestones M0–M7 and 34 issues (#13–#46): M0 3, M1 7, M2 5,
    one epic each for M3–M7, 8 security, 6 bugs, 1 deferred-dependencies. Moved Known issues to GitHub.
- 2026-12-03: M0 closed.
  - #13 (user): `JWT_SECRET` rotated, old Atlas cluster deleted or re-passworded, dev database created.
  - #14: in a fresh session, all 5 project agents loaded with their file-set models; `git push origin HEAD:main` was
    blocked by `guard-push.mjs` at PreToolUse, before git ran.
  - #15: prompt audit done by hand (`/doctor` is a built-in only the user can run). Pruned the stale gh-path note,
    clarified the audit step, fixed `master` and pre-tag wording in PRODUCT.md, aligned M1 step 1 with the new dev DB,
    and added dated notes to ADRs 0012, 0014 and 0015.
  - M0 done checks, all pass: repo settings (`default_branch=main`, squash only, `delete_branch_on_merge=true`,
    secret scanning and push protection enabled); ruleset 28653608 active on the default branch (PR required,
    `ci-pass` required, deletion and force-push blocked, linear history, no bypass); remote heads are `main` only,
    with both archive tags and `legacy-2020`; CI green on #12 (gitleaks full history, `ci-pass`); hook verified (#14).
- 2026-12-03: M1 started (PR 1: install and build).
  - User decision: a minimal version bump of a dependency the roadmap doesn't name is pre-approved when it clears a
    confirmed blocker, and each one is logged here with its error. New packages still need approval.
  - `npm ci` (root) and `npm ci --prefix client` passed unchanged on Node 26.14 / npm 11.21. npm 11 skipped the
    `core-js` and `core-js-pure` postinstall scripts (funding notices only).
  - #16: the dev database connects and pings `{"ok":1}`. The check used Mongoose 6.13.13 in a scratchpad folder,
    read-only, and printed no values.
  - Blocker, confirmed, fixed in PR 2: Mongoose 5.13.22 (mongodb driver 3.7.4) fails to connect with
    `MongoParseError: URI malformed, cannot be parsed`. Node 26's legacy `url.parse()` throws `ERR_INVALID_ARG_VALUE`
    on multi-host URIs, which every Atlas SRV URI resolves to. Not the `util.is*` removal predicted in the roadmap.
  - Forced change: `npm run client-build` failed with `SassError: Undefined variable` for `$color--base--ink` in
    `client/src/components/header/header.scss`. Commit 84adddb (2024) referenced a variable that is never defined on
    `main`, so the build had been broken since then, independent of Node. Restored the previous `color: $color-text`.
    The build now compiles with no warnings.
  - Pinned Node: `.nvmrc` = `26`, `engines` `node: 26.x`, `npm: >=11` (root `package.json` and its lockfile root
    entry).
  - `ESLINT_USE_FLAT_CONFIG` didn't block anything: the client uses `.eslintrc.js`, and ESLint 8 uses flat config
    only when the variable is `true`.
  - CI: added the `install-build` job (`npm ci` twice and the client build, Node from `.nvmrc`) under `needs` of
    `ci-pass`.
- 2026-12-03: M1 PR 2 (run locally).
  - Forced change: Mongoose 5.13.22 → 6.13.13 (mongodb driver 3.7.4 → 4.17.2) for the `url.parse()` error above.
    6.x is the lowest major whose driver parses URIs with WHATWG `URL`. Mongoose 6 then rejected the old connect
    options (`MongoParseError: options usecreateindex, usefindandmodify are not supported`), so `server/app.js` now
    calls `mongoose.connect(db)` with no options. It also sets `strictQuery: false`, which keeps Mongoose 5's query
    filtering; Mongoose 6 defaults it to `true`. All query filters use schema paths (`id`, `userId`, `isPublic`).
    `Model.remove`, `findOneAndRemove` and `findByIdAndRemove` still exist in 6.
  - Forced change: the API crashed on load with `TypeError: Cannot read properties of undefined (reading 'prototype')`
    in `buffer-equal-constant-time` (jsonwebtoken → jws → jwa), because Node 25+ removed `buffer.SlowBuffer`. Updated
    the transitive `jwa` 1.4.1 → 1.4.2 (lockfile only, inside jws's `^1.4.1` range); 1.4.2 uses
    `crypto.timingSafeEqual` and loads that package only as a fallback.
  - concurrently 3.6.1 and nodemon 3.0.3 work on Node 26; no change.
  - `GET /api/programs/public` answers 404 "No programs found" until a program is published, which is existing
    behaviour. It returned 200 after the publish check below.
  - Added `scripts/smoke.mjs`: register, log in, get user, create log, add entry, then sync returns the entry. It
    cleans up its user and log, and accepts 200 or 404 from `/api/programs/public`. It passes against `npm run dev`
    (also through the :3000 proxy) and against production mode, and exits 1 when the server is down.
  - Manual check in Chrome: local mode (an entry saved and survived a reload) and program editing (duplicate,
    rename, save) work. Publish crashed the client (#51, a code bug, not Node). The user chose a separate fix PR (#53),
    because the bug blocks the publish/browse check. With the fix, the program published, showed under Public, and
    `/api/programs/public` returned 200. One public program, "M1 check program" by Guest, stays in the dev DB.
  - Production mode (`$env:NODE_ENV='production'; npm start` in PowerShell): `/` and the SPA route `/programs/public`
    serve the built `index.html`, and `/api/programs/public` returns 200.
- 2026-12-03: M1 close-out (PR 3). The user merged #50, #52 and #53.
  - Reviewer agent (Opus) on #52 and #53: approved both. Follow-ups:
    - Mongoose 6 behaviour change: updates now drop `undefined` keys instead of setting them to `null`. So
      `/api/program/update` and `PUT /api/programs-list` without a field leave it unchanged instead of clearing it.
      Recorded for M2's characterization tests.
    - The Mongoose 6 lockfile also brings in mongodb 4's optional `@aws-sdk/credential-providers` (about 23
      `@aws-sdk`/`@smithy` packages) and moves `@types/node` from 20 to 26. Harmless; left as is.
    - `scripts/smoke.mjs` left its test user behind if register passed and login then failed. Cleanup now falls back
      to the register token and always tries to delete the log. Checked with a forced wrong-password login: the user
      was deleted, exit 1.
    - New bug #54 (M4): `/edit-program` crashes when no program is selected. The other findings were already tracked
      (#32–#34, #38, #40).
  - #45 moved to M2, with a comment: Jest 27 can't parse axios 1.x's ESM entry.
  - README: Windows-first Getting started (#20).
  - Prompt audit: the CLAUDE.md Commands section is verified, no longer "expected broken". It adds the smoke script
    and nodemon/Windows notes, and makes `client/.env` optional. ADR 0008 gets a dated note on Mongoose 6. No stale
    instructions in `.claude/`. `/doctor prompt-audit` is pending (the user runs it).
  - M1 done checks, all pass:
    - Clean clone of `main` (6002723) from GitHub on Node 26.14: `npm ci; npm ci --prefix client;
      npm run client-build` → 0 / 0 / 0.
    - `npm run dev`: `GET /api/programs/public` → 200, and the tracker renders at :3000.
    - `node scripts/smoke.mjs` → exit 0.
    - Production mode serves the built client at :5000.
    - `install-build` is green in CI on #50, #52, #53 and `main`.
    - Every forced change is in this log: the Sass variable, Mongoose 6 with its connect options, jwa, and the #51
      fix.
- 2026-12-03: M1 closed. The user merged #55 and ran `/doctor prompt-audit`.
  - The audit covered `CLAUDE.md` and the 5 project agents (target: Opus 5.5, or each agent's pinned model). The
    user-level synced skills were reported only. Findings: 2 to edit, 3 flags; no pressure language, scaffolds or
    conflicts. Every path, script and version named in `CLAUDE.md` checks out.
  - Applied at the user's request:
    - The fixed "about 40 lines" report caps in `CLAUDE.md` and all 5 agents became "only what the orchestrator
      needs to act on" (a numeric output cap).
    - `CLAUDE.md`'s lint line now says that `npm run lint --prefix client` exits with stylelint's status only. The
      script joins ESLint and stylelint with `&`.
  - Left for the user to decide (flags, no edit):
    - `CLAUDE.md:17`: "creating external accounts or resources" is broader than ADR 0011 ("creating accounts, adding
      new tools"). It doesn't say whether GitHub issues and milestones count; in M1 Claude treated them as routine
      (#51, #54, moving #45).
    - "`/doctor prompt-audit` (a built-in command Claude can't invoke)": in this session the command ran the
      `claude-api` skill's `prompt-audit` subcommand, which Claude can probably invoke itself.
    - "built-in Explore would run on Opus": not checkable from the repository.
- 2026-12-03: M2 started. The user approved the detailed plan (ROADMAP M2).
  - Survey:
    - I read the 5 route files myself: 19 endpoints.
    - One Sonnet explorer (73k tokens) mapped the 5 UI flows and the client's import chains.
  - Findings that shaped the plan:
    - Tracker cells are bare `div.entry` with no role, label or test id, so end-to-end selectors live in page objects.
    - The client utilities import through `jsconfig` baseUrl paths, and `programs.utils` imports PNGs and `shortid`.
    - Sign-up hits #42 silently: `/api/program/update` returns 404 for the standard program.
  - Decisions:
    - #45: the client tests move to Vitest, and Jest 27 is not fixed.
    - The tests run on MongoDB 7.0 in memory.
    - Single attended session, with Sonnet test-writers, instead of the cloud plus worktree split. The ROADMAP gives
      the token reasoning.
  - Package versions: `vitest` 5.1.2, `supertest` 7.3.2, `mongodb-memory-server` 11.4.0, `@playwright/test` 1.65.2.
    CI took 38 s on `main` before M2.
  - Issues: rewrote #22–#26 and #45 with each step's details and "Done when"; created #57 (close-out).
