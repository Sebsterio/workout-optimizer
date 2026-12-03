# Status

Last updated: 2026-12-03

## Current state
- **Milestone:** M1 in progress (started 2026-12-03). PR 1 (install and build) and PR 2 (run locally) are open, plus
  a separate fix PR for #51 (publish crash).
- **Build:** on Node 26.14, `npm ci`, `npm ci --prefix client` and `npm run client-build` pass. `npm run dev` and
  production mode run, and `node scripts/smoke.mjs` passes against both. There are no automated tests yet.
- **Repo:**
  - Public on GitHub, MIT license. Default branch is `main` (renamed from `master`).
  - Tags on the remote: `archive/theme-js-2024` (520de02), `archive/glass-ui-2024` (b87cd1e), `legacy-2020` (98af34e).
- **Secrets:** no live credentials in history. The old `config/default.json` in commit 951ac44 was treated as exposed;
  `JWT_SECRET` is rotated and the old database deleted or re-passworded
  ([ADR 0012](decisions/0012-repo-housekeeping-and-secrets.md)).
- **Local environment:** the root `.env` holds `MONGO_URI` and `JWT_SECRET`; `client/.env` holds `ESLINT_USE_FLAT_CONFIG`.
  Values were not read. `MONGO_URI` connects to the new dev database (#16), whose URI names no database, so data goes to
  the default `test` database.

## Next step
M1 in 3 PRs ([milestone](https://github.com/Sebsterio/workout-optimizer/milestone/2),
[ROADMAP.md](ROADMAP.md#m1-install-build-and-run-locally-no-optional-upgrades)):
- PR 1 (#50): Node pin, install, client build, `install-build` CI job (#16, #17, #21).
- PR 2: make `npm run dev` and production mode work (Mongoose bump, jwa), add `scripts/smoke.mjs`, and do the
  manual browser check (#18, #19).
- Fix PR for #51: publishing a program crashed the client, which blocked the publish/browse check.
- PR 3, next: README Getting started, `npm audit` / `npm outdated` counts, M1 close-out (#20).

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
    rename, save) work. Publish crashed the client (#51, a code bug, not Node). The user chose a separate fix PR,
    because the bug blocks the publish/browse check. With the fix, the program published, showed under Public, and
    `/api/programs/public` returned 200. One public program, "M1 check program" by Guest, stays in the dev DB.
  - Production mode (`$env:NODE_ENV='production'; npm start` in PowerShell): `/` and the SPA route `/programs/public`
    serve the built `index.html`, and `/api/programs/public` returns 200.
