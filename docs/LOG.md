# Log

**History only, no new entries; closed milestones live in their epic.** Frozen on 2026-12-11, after M4a
([ADR 0015](decisions/0015-knowledge-in-repo.md)).

The project's history through M4a: what was done, decided, forced or surprising, with dates. The detailed plans of
those milestones are in [ROADMAP-ARCHIVE.md](ROADMAP-ARCHIVE.md).

**Don't read this file at session start.** Search it (`Grep` for an issue number, a package or a milestone heading)
when the history of a past change matters.

**Writing entries:**
- One `##` heading per milestone; date each bullet.
- Record what a PR description doesn't: decisions and who made them, forced changes with the error that forced them,
  surprises, and lessons. Link the PR or issue instead of repeating it.
- When a lesson still applies, put it where it acts (CLAUDE.md, a rule, ROADMAP, an issue). This log is only the
  record.

## Discovery
- 2026-12-02: Discovery.
  - Surveyed the code with 3 Sonnet subagents and mined git history in one pass.
  - Interviewed the user over 4 rounds.
  - Wrote CLAUDE.md, PRODUCT.md, ROADMAP.md, this file and ADRs 0001–0015.

## M0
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

## M1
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

## M2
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
- 2026-12-03: M2 work, all in one session.
  - **PRs merged by the user:**
    - #59 split building the app from connecting and listening (#26, the only production change).
    - #60 Vitest harness and API tests (#22, #45).
    - #62 review fixes that landed after #60 merged.
    - #63 Playwright end-to-end tests (#23).
    - #64 CI time limits.
  - **PRs merged by Claude** (docs or tests only, green, ADR 0011): #58 plan, #61 client unit tests (#24), #67
    expected-fail tests for #65 and #66.
  - **Reviews:**
    - The reviewer agent (Opus) checked #59, #60 and #63. It approved #59 and #60, and asked for changes on #63; all
      findings were applied.
    - Notable fixes:
      - the route listing moved into the one helper that knows Express (#62);
      - the cache keys name the runner image (`ubuntu-latest` is now ubuntu-26.04);
      - one e2e assertion re-checked the first response instead of the second;
      - the end-to-end server is no longer reused across worktrees.
  - **Forced changes and surprises** (none in app source beyond #59):
    - **Windows drive-letter case.** With a lowercase cwd (`c:\…`, as in VS Code's terminal), Vitest loaded its runner
      from `c:\` while Vite resolved the tests' `vitest` import to `C:\`. Every API test then failed with
      `TypeError: Cannot read properties of undefined (reading 'config')`. Fixed with `scripts/vitest.mjs`, which starts
      Vitest from the realpath. Claude Code's automatic worktree isolation failed on the same mismatch, so worktrees
      were created by hand at `C:/…`.
    - **mongodb-memory-server defaults.** It defaults to MongoDB 8.2.6, so 7.0.48 is pinned in `package.json`
      `config`, and the postinstall download is off. The Windows binary is 607 MB, the Linux one 83 MB.
    - **Disk full.** The end-to-end launcher leaked about 260 MB per run: on Windows, Playwright force-kills its web
      server, so `stop()` never ran. 28 temp databases (6.9 GB) filled drive C:. With the user's approval Claude
      deleted them; the launcher now reuses one folder per checkout and port and empties it at start.
    - **CI stall.** The first `e2e` run on `main` (47162271047) spent 14 minutes in
      `playwright install --with-deps`; the same step took under a minute on the PRs. It ended green after 14m47s.
      Its log shows the browser download was fine, but apt downloads from `azure.archive.ubuntu.com` crawled, with
      gaps of 1–5 minutes between packages. #64 adds time limits to every job and splits the browser download from the
      apt install (5 minutes each), so a repeat fails fast and can be rerun. If it recurs, use Playwright's container
      image, which has the libraries preinstalled (M5).
    - **Denied actions:** an edit to `.claude/settings.json` (allow rules for the test commands) and `gh run cancel`.
      Neither was worked around; the allow rules are left for the user.
    - **The push guard** blocked a bare `git push` run from a worktree, because the main checkout was on `main`.
      Pushing with an explicit branch name works.
  - **Findings pinned in tests:**
    - #35's "update writes any client field" doesn't reproduce; the id-collision half does. Comment on #35.
    - #41's expected-fail assumes the fix stores `PTs`; delete it if the fix removes the read instead. Comment on #41.
    - #42 happens only for programs made offline. The standard program is a public template and is never uploaded.
    - After registering, the app lands on the tracker; "Welcome" is on the Account page.
    - "Use offline" chosen on `/account` leaves you on the Account page.
    - Saving your own public program adds a second private row with the same name. Its intended behaviour is
      undecided (M6, public library).
  - **New bugs:** #65 (log and programs-list create accept duplicates per user) and #66 (input labels not linked to
    their controls). Both are M4, with expected-fail tests from #67.
  - **Execution mode:**
    - Single session.
    - Subagents:
      - Sonnet: explorer 73k; test-writers 50k (API), 41k (unit) and 93k (e2e).
      - Opus reviewer: 22k, 77k and 61k.
    - Two subagents at most ran in parallel, in hand-made worktrees.
    - `/loop` watched #63's CI for 4 ticks with no fix iterations. A background `gh pr checks --watch` would have done
      as well; `/loop` only pays off when CI needs several fix-and-push rounds.
  - **M2 done checks, all pass:**
    - On Windows on `main` (f5b5a04 plus #67), from a lowercase-drive shell:
      - `npm test` → `Test Files 12 passed (12)`, `Tests 185 passed | 21 expected fail (206)`;
      - `npm run test:api` → 7 files, covering all 19 endpoints and the route inventory;
      - `npm run client-test` → `5 passed`, exit 0, so #45 is closed.
    - Every open bug and security issue has an expected-fail test that names and links it, and each issue links back
      (#25 closed): #32–#44 and #54, plus the new #65 and #66. In all, 21 Vitest `it.fails` and 2 Playwright
      `test.fail()`.
    - `npm run client-build; npm run test:e2e` → `12 passed (29.2s)`: the 5 flows, the #42 and #66 pins, and the
      expected-fail tests for #54 and #66. It runs with no `.env`, in CI as well.
    - `node scripts/smoke.mjs` → `SMOKE PASSED` against the dev API (`npm run server`, the API half of `npm run dev`)
      and against production mode, where `GET /` → 200.
    - CI on `main`, run 47167060597 (1e5796a), is green:
      - `test` and `e2e` run under `ci-pass`;
      - the whole run took **1m26s** (`e2e` 1m11s, `test` 32s);
      - the `e2e` job logged `Cache hit for: mongodb-ubuntu26-X64-mms11.4.0-7.0.48` and
        `Cache hit for: playwright-ubuntu26-X64-1.65.2`; the first `main` run had seeded them.
- 2026-12-03: M2 closed. The user ran `/doctor prompt-audit`.
  - Same scope and targets as the M1 audit. All project lines date from 2026-12-02/03, so none patch an older model.
    Findings: 1 to edit, 4 flags; every path, script, port and hook claim in `CLAUDE.md` checks out.
  - Applied at the user's request: test-writer's description no longer says "Use for M2".
  - Left for the user to decide (flags, no edit):
    - `CLAUDE.md:17` "creating external accounts or resources" is still broader than ADR 0011 (open since M1).
    - test-writer's "Test what the code does today, not what it should do" fits M4 but not test-first fixes or M6
      features. Decide whether it stays characterization-only.
    - Synced user-level skills (report only): deep-research forbids the coordinator from researching even single-fact
      questions; skill-creator's example uses the all-caps "ALWAYS" its own advice warns against.

## Between M2 and M3
- 2026-12-03: Outside the roadmap, at the user's request.
  - #70 (merged, self-merge authorized by the user): allow rules in `.claude/settings.json` for `npm test`,
    `npm run test:api`, `npm run test:e2e` and the headless Chromium install.
  - #71 (merged at the user's request): `npm run test:e2e:ui` (UI mode) and `npm run test:e2e:debug` (headed,
    Playwright Inspector), so the user can run and step through the end-to-end tests. They need the full Chromium
    (`npx playwright install chromium`, installed locally with the user's approval). README "Testing" explains them.
- 2026-12-03: Split the log out of STATUS.md into this file, and moved the M0–M2 plans to ROADMAP-ARCHIVE.md
  ([ADR 0015](decisions/0015-knowledge-in-repo.md) note). Before the move, lessons found only in the log went to
  where they act: the open audit flags to STATUS "Open decisions", the Playwright container fallback to ROADMAP M5,
  the duplicate public-program row to M6, the `/loop` lesson to Execution modes, and the dev DB fixture to STATUS.

## M3
- 2026-12-03: M3 started. The plan is in ROADMAP M3; the issues are #73–#79 under epic #27.
  - User decisions: the ADRs are decided in 4 rounds in the session, with one docs PR per round that Claude merges
    once green. When the evidence is close, the recommendation leans to mainstream tools.
  - Survey (explorer agents, Sonnet):
    - The server is 676 lines and the client about 5,100 lines in 167 files.
    - Sync never pushes, and the server wins on pull, so offline edits are lost on the next pull.
  - Research (three Sonnet briefs, run in the background, much of it from search snippets) flagged these facts. Each
    is checked against a primary source before an ADR relies on it:
    - Vite 8 runs on Rolldown.
    - React Router 8 needs React 19.2.7+, and `react-router-dom` is gone.
    - TypeScript 7, the Go port, is stable, but its programmatic API comes only in 7.1.
    - ESLint 10 is current; ESLint 9 reached end of life on 2026-08-06.
    - Node 26 type stripping is stable.
    - The Atlas free tier pauses after 30 days without activity.
    - Prisma 7 dropped MongoDB.
    - redux-persist is unmaintained.
    - vite-plugin-pwa's maintenance status is uncertain.
  - The scout's npm table (Haiku) settled several of these:
    - typescript-eslint 8.74 needs TypeScript below 6.1.
    - vite-plugin-pwa 2.0 (2026-10-03) supports Vite 8.
    - ts-rest's last release was in 2025-03, and it supports only Zod 3.
- 2026-12-03: Round 1 (#73). The user accepted ADRs 0016–0019 as recommended.
  - The user chose to settle the test-writer flag with two test modes in ADR 0019, characterization and test-first.
    The agent's instructions change in a separate PR, which the user merges.
  - Spike B (`migrator` agent, Sonnet, throwaway worktree `C:/wo-spike-toolchain`, never pushed). Everything passed
    except client lint:
    - npm workspaces with a shared `.ts` package worked on Windows. Node 26 imported it with no flags, also from
      CommonJS, and Vite bundled it.
    - The client built on Vite 8 with React 19.3, still on React Router 5 and Redux 4.
    - `npm test`, the unit project and all 12 e2e tests passed.
    - Client lint failed because ESLint 10 found no flat config.
    - Friction: JSX in `.js` files (ADR 0017 renames them to `.jsx`), and Sass `loadPaths`.
  - Flake seen in spike B: the first `npm test` run failed with "MongoMemoryServer Instance failed to start within
    10000ms", and a rerun passed. If it recurs in CI, raise the launch timeout.
  - A transient "unable to write symref for HEAD: Permission denied" on `git switch -c`, while the spike ran in
    another worktree. The branch was created; a second `git switch` worked.
- 2026-12-03: Round 2 (#74) was decided in chat:
  - sync: our own per-record sync;
  - client store: Dexie;
  - each program stored as one record.
  - On the database, the user chose to **stay on MongoDB** over Claude's recommendation of Postgres (Neon, Drizzle,
    PGlite). Claude's case had been the structural constraints for #39, #65 and #35, Neon's free tier never pausing,
    and PGlite for offline dev and tests. The ADRs follow spike A (#75).
- 2026-12-03: Spike A (#75), run by a `general-purpose` agent on Sonnet in the throwaway worktree `C:/wo-spike-sync`,
  never pushed.
  - Per-record sync on a MongoDB replica set in memory, with Mongoose 9 and Zod 4: 512 lines. All 12 scenario tests
    passed in 3 runs of about 8 s. The details are in ADR 0020.
  - The variant without transactions lost records on every run (31, 34 and 29 of 40 reached the third device).
  - Mongoose 9 breaks 7 API tests through removed delete calls (listed in ADR 0021).
  - The 5-hour usage limit stopped the spike agent part-way. It resumed through SendMessage once the limit reset,
    with its earlier installs kept. **Lesson:** a background agent stopped by the limit can be resumed rather than
    restarted.
- 2026-12-03: Round 2's ADRs 0020–0022 were written.
- 2026-12-03: Round 3 (#76) was decided in chat, all as recommended:
  - Express 5;
  - a shared Zod API contract, with no RPC library;
  - Better Auth with cookie sessions;
  - password reset by email in v1, with the email provider account created by the user in M5 or M6.
- 2026-12-03: Round 3's ADRs 0023–0024 were written. Found while writing:
  - Without email verification, sign-up can't hide that an email is already taken. ADR 0024 records sign-up as the
    exception to PRODUCT.md's "never reveal which accounts exist", softened by rate limits. The close-out updates
    PRODUCT.md.
  - Two Better Auth claims rest on the research brief only, and M4 checks them: collection creation on MongoDB without
    `migrate`, and rate-limit database storage on MongoDB.
- 2026-12-03: Round 4 (#77):
  - Accepted as recommended: React Router 8 in declarative mode, and vite-plugin-pwa 2.
    - The plugin is frozen to critical fixes while its successor is prepared
      ([vite-pwa#933](https://github.com/vite-pwa/vite-plugin-pwa/issues/933)), so it's isolated for a later swap.
  - Tokens: the user chose plain CSS custom properties, and moved the UI planning and migration until after M4. Claude
    checked whether M4 forced any of it sooner, and found nothing: colours sit in `.scss` files that M4 doesn't need to
    touch. The user then placed the work in a new milestone, **M4b: UI and design tokens**, between M4 and M5.
    - ADR 0027 amends ADR 0003's timing, with a dated note in 0003.
    - The ROADMAP moves design tokens from M4 to M4b.
    - A GitHub milestone and an epic were created for M4b.
- 2026-12-03: Step 7 (#78), the consistency review and the M4 split.
  - The `reviewer` agent (Opus) read ADRs 0016–0027 with PRODUCT.md and ROADMAP M4–M6, and found 15 issues: 2
    conflicts, 8 gaps, 3 references and 3 nits.
  - The one that mattered most: whole-record last-write-wins on a settings record that held the saved-program list
    would have hidden programs that two devices created offline. That is silent data loss. **Fix:** the saved programs
    are derived from the program records, and settings keeps only the current program.
  - Claude fixed the gaps within the accepted decisions:
    - ids and dates in the data model;
    - CSRF origin checks in `route()`, and the rule that queries are scoped to the session's user;
    - Better Auth's IP handling behind Cloud Run;
    - `BETTER_AUTH_SECRET` and `APP_URL`;
    - Better Auth's client for the auth flows;
    - a deletion test that scans every collection;
    - a lint rule against building a regex from input;
    - dated notes on ADRs 0008 and 0009.
  - User decisions:
    - Signing in to an existing account merges the local data.
    - Password reset and its email provider are built in M6. Account deletion is built in M4, so #39 moves to M4.
    - The M4 order is accepted as proposed.
  - M4 split: 12 ordered issues, #87–#98, with the checklist in epic #28. Each of the 17 open M4 issues got a comment
    naming its step. PRODUCT.md's updates wait for the close-out (#79).
- 2026-12-03: Close-out (#79), all but the prompt audit, which only the user can run.
  - PRODUCT.md:
    - local data is merged on sign-up and sign-in;
    - password reset is in the v1 scope (built in M6);
    - sessions expire;
    - same origin, so no CORS;
    - sign-up is the one exception to "never reveal which accounts exist";
    - the Redux lesson is marked as settled;
    - the open question on merging local data is removed.
  - The M3 plan moved to ROADMAP-ARCHIVE. ROADMAP's execution modes gained three M3 lessons:
    - resuming an agent stopped by the usage limit;
    - checking research from search snippets against primary sources;
    - worktree folders under `C:/` left for the user to delete.
  - Claude's audit of the instructions found nothing stale yet, and two items that go stale during M4, noted on their
    issues:
    - the `client/build/` mentions in CLAUDE.md and the five agents, for Vite's `client/dist` (#88);
    - `npm ci --prefix client` in `.claude/settings.json` and CLAUDE.md, after the workspace switch (#87).
  - Token use: 3 research briefs and 2 spikes on Sonnet, the version table on Haiku, 2 surveys on Sonnet, and 1 review
    on Opus. That's about 450k subagent tokens in all, by the agents' own reports.
- 2026-12-03: The user ran `/doctor prompt-audit` (target Opus 5.5; subagents against their own models), which closes
  M3.
  - One finding: CLAUDE.md said every Redux slice has actions, types, reducer, operations and selectors files, but
    `error/` and `modal/` have no operations file and `programs-list/` no selectors file. Rewritten.
  - One low-confidence flag, left unedited: the `migrator` description names M4, which goes stale when M4 closes.
  - Nothing written for older models: no boosters, reasoning scaffolds or verification rituals. All 25 paths and
    every npm script the instructions name exist.

## CI hardening (before M4)
- 2026-12-03: The `e2e` job's apt step (`playwright install-deps`) stalled again: over 5 minutes on PR #82 (run
  47203740534, docs only), after 14 minutes on M2's first run on `main`. Before the autonomous M4 the user had it fixed
  in `chore/ci-e2e-container`:
  - `e2e` runs in `mcr.microsoft.com/playwright:v<version>-noble`. A new `changes` job reads the version from
    `package-lock.json` and passes it to `container.image`, so a Playwright bump moves the image with it, and a
    "Check the browser" step fails clearly if the image lacks the build `@playwright/test` wants. setup-node still
    installs Node 26 over the image's own Node.
  - In a container `$ImageOS` is unset and HOME is `/github/home`, so the MongoDB cache key names the OS from
    `/etc/os-release` instead.
  - Docs-only PRs (`*.md`, `docs/**`) skip install-build, test and e2e, using a `git diff` step rather than a new
    action. `ci-pass` accepts a skip only for those three jobs and only when `changes` said docs-only.

## M4 run setup
- 2026-12-03: Set up M4 to run unattended ([ADR 0028](decisions/0028-m4-integration-branch.md)). Decided with the user:
  - an integration branch `m4`, into which Claude merges step PRs;
  - small design calls settled now, with one planned stop at step 7;
  - steps run sequentially;
  - the guard hooks also run from user-level settings.
- A fresh-context review of the M4 plan (reviewer agent, Opus) found 14 gaps. Among them:
  - step 1 breaks CI's installs;
  - steps 6–8 rewrite M2 assertions with no rule for it;
  - e2e has no replica set for transactions;
  - nothing owns `scripts/smoke.mjs` after the auth change;
  - `/client/dist/` isn't in `.gitignore`.

  Each finding is now a "Plan review additions" section on #87–#98, and CI gained lint, typecheck, test-guard and
  hooks jobs.
- Facts checked in the Claude Code docs, which shaped the setup:
  - Auto mode works on Max and on native Windows, but it pauses for a human after 3 blocks in a row or 20 in all, so
    the allowlist was widened.
  - Auto mode reads `autoMode` only from user settings, and `defaultMode` can't be set in project settings.
  - Native Windows has no Bash sandbox.
  - Claude Approvals needs a Team or Enterprise plan.
  - Fable can bill to usage credits.
- **Surprise:** `autoContinueAtUsageLimit` (on by default) stops after 3 continuations and doesn't wait for a weekly
  reset. What lets a run wait through any limit is `CLAUDE_CODE_RETRY_WATCHDOG=1`: with it, a request waits for the
  session or weekly limit to reset (`CLAUDE_CODE_RETRY_WATCHDOG_MAX_USAGE_LIMIT_WAIT_MS` has no cap by default), and
  `CLAUDE_CODE_RETRY_WATCHDOG_USAGE_LIMIT_RECHECK_MS` sets how often it checks (docs: errors, "Tune retry behavior").
  A doc summary had first given only the `MAX_USAGE_LIMIT_WAIT_MS` name, so the plan omitted the watchdog switch that
  variable depends on.
- 2026-12-03: M4 setup finished. `m4` was created from `main` (4bb3825) and its ruleset applied by the user
  (`.github/rulesets/m4.json`: no deletion or force push, PR with squash only, `ci-pass` required, no bypass). The
  user-level guard hooks are installed. Live checks:
  - a push to `m4` is blocked by `guard-push.mjs`;
  - a write to `.github/` is blocked by the user-level `guard-edit.mjs`;
  - an app-code PR into `main` is refused by `guard-merge.mjs` (PR #107, closed unmerged);
  - this docs-only PR is the check that a green, guardrail-free squash into `m4` merges.
  - Not checked live: the guardrail-path refusal on a real PR. Claude can't create a PR that touches `.claude/`,
    because the edit guard blocks it, so that branch is covered by the hook tests and a fixture only.

## M4
- 2026-12-04, step 1 (#87), workspaces and TypeScript scaffolding. Forced or surprising:
  - **Create React App and a `client/tsconfig.json` don't mix.** CRA treats a `tsconfig.json` as a TypeScript project,
    rewrites it, and refuses to run next to `jsconfig.json`. The client's config is `client/tsconfig.app.json` until
    step 2 replaces CRA.
  - **react-scripts 5 declares `typescript` as an optional peer `^3.2.1 || ^4`.** With TypeScript 6 in the same tree,
    npm fails with ERESOLVE. A scoped root `overrides` entry (`react-scripts` → `typescript: $typescript`) satisfies
    it; it goes with react-scripts in step 2.
  - **The client stays CommonJS until step 2.** CRA's webpack 5 requires fully specified imports (`./App.js`) in a
    `"type": "module"` package, so the client gets `"type": "module"` with Vite. The root, `server` and `shared` are
    ESM now.
  - **One root lockfile resolved the client's ranges afresh.** The old `client/package-lock.json` can't be imported,
    so direct client dependencies moved forward within their `^` ranges (for example prettier 3.2.5 → 3.10.2,
    sass 1.71.1 → 1.108.2, axios 1.6.7 → 1.22.0, stylelint 16.5.0 → 16.26.1). Prettier 3.10 indents a comment in
    `client/src/serviceWorker.js` differently, so that file was reformatted (whitespace only). Pinning the old
    versions with `npm install -w client <pkg>@<old>` was tried and dropped: it nests them in `client/node_modules`,
    where the hoisted `sass-loader` can't find `sass`, and the build fails with "Cannot find module 'sass'".
  - **stylelint 16.26 writes `client/.stylelintcache`.** `.stylelintrc.js` has `cache: true`; 16.5 ignored it, 16.26
    honours it. The file is now in `client/.gitignore`.
  - **The edit guard's shell heuristic blocks some reads.** A read-only `grep` whose arguments held both
    `server.js"` and a `.claude/` path was blocked by `guard-edit.mjs`. `.claude/settings.json` was read with the Read
    tool instead (reported on #104).
- 2026-12-04, step 2 (#88), Vite and ESLint 10. Forced or surprising:
  - **redux-persist's CommonJS storage broke the Vite production build.** `import storage from
    "redux-persist/lib/storage"` gave a blank page with "r.getItem is not a function": the production bundler doesn't
    unwrap that module's default export. `redux-persist/es/storage` (the same code as ESM) fixed it, and e2e found it.
  - **stylelint 18's standard config adds `property-no-deprecated` and
    `declaration-property-value-keyword-no-deprecated`.** They flag `grid-gap`, `clip` and `appearance: button`. Both
    stay on: `grid-gap` became `gap` (same rendering), and the other two lines carry a `stylelint-disable-next-line`
    with a reason, until M4b restyles them (ADR 0027).
  - **Only rules-of-hooks and exhaustive-deps from eslint-plugin-react-hooks 7.** Its React Compiler rules are left
    off until React 19 (step 3); the two on are what CRA's preset had.
  - **No eslint-plugin-react needed.** ESLint 10 counts JSX references, so components used only in JSX aren't reported
    as unused. With the automatic JSX runtime, 66 `import React from "react"` lines became unused and were removed.
  - **Vite 8 keeps a dev-server lock** in `client/node_modules/.vite/lock`, holding the server's process ID. A
    force-killed dev server leaves it behind, and when Windows reuses that ID for another process, the next
    `npm run dev` stops with "Found another Vite dev process for this project". Delete the lock folder (README).
  - **Leftovers, not removed (not named in #88):** `stylelint-config-prettier-scss` and `stylelint-prettier` still
    pull in a nested stylelint 16; no rule of theirs is on. Step 12's dependency pass can drop them.
- 2026-12-04, step 3 (#89), React 19 and the component tests. Forced or surprising:
  - **react-redux 9 declares an optional `redux ^5` peer**, and npm fails with ERESOLVE against redux 4.2.1
    ("Conflicting peer dependency: redux@5.0.1"). A scoped root override (`react-redux` → `redux: ^4.0.5`) avoids a
    redux, redux-thunk and redux-persist upgrade cascade one step before Redux is removed (step 10).
  - **Two React copies in the bundle.** `@testing-library/react` 9 peered on `react@*`, so npm kept React 16 at the
    root, and the hoisted react-router 5 resolved it: the first Vite build bundled 16.14.0 and 19.3.1. With
    Testing Library 16, `npm dedupe` left a single React 19.3.1; a temporary Vite `resolve.dedupe` was removed again.
  - **StrictMode in React 19 re-runs mount effects in dev.** react-router 5's `<Redirect to="programs/private">`
    (relative) fired twice and landed on `/programs/programs/private`. Made absolute. In dev, the app's startup
    `/api/auth` request also runs twice; the e2e suite runs the production build, where it runs once.
  - **The console fixture ignores Chromium's "Failed to load resource: … status of 4xx" lines**: they are the
    browser's network log for API answers the tests expect (401 on `/api/auth` when logged out, 404s), asserted
    through `ApiLog`. Any other console error, warning or page error fails the test unless the test declares it with
    an issue link (only #54 does).
  - **Axe found two rules.** `color-contrast` (#114) is pinned in the scans and labelled `m4b` (a new label) for the
    tokens work. `scrollable-region-focusable` (#115) was fixed here (focusable, named regions), since only
    colour-contrast may stay open past M4 (ROADMAP done condition 3).
  - **The a11y spec is `z-a11y.spec.js`**: the specs share one database and run in name order, and the scan publishes
    a program, which broke `publish-browse`'s empty-state test when it ran first.
- 2026-12-04, step 4 (#90), React Router 8. Forced or surprising:
  - **Declarative mode has no `errorElement`** (it belongs to the data routers), so the per-route error boundary is
    our own class component, `RouteErrorBoundary`, reset on navigation.
  - **The nested editor URL broke a relative API path.** From `/programs/<id>/edit`, `"api/program/update"` resolves
    under `/programs/<id>/`. It is absolute now, so the `it.fails("#44: …")` test for that one request flipped to a
    normal test. #44 itself stays open: the other relative paths go with the typed `call()` in step 7.
  - **`state.programs.editing` is gone.** The URL id is the only record of the edited program. Editing a public program
    makes a copy with a new id, so the editor and the field modal navigate (replace) to the copy's URL.
  - **No route needs an account yet** (publishing is a button), so `RequireAccount` exists with tests but guards
    nothing until step 8.
  - **Legacy `/edit-program` redirects to `/programs/private`**: that's #54's expected result for a missing program,
    and keeps old bookmarks working.
- 2026-12-04, step 5 (#91), Mongoose 9 and MongoDB 8.0:
  - **MongoDB 8.0.38**, the current 8.0 release in `downloads.mongodb.org/current.json`. Not every patch number
    exists: 8.0.31, 8.0.36 and 8.0.39 return 403 on `fastdl.mongodb.org` for both Windows and Ubuntu 24.04. The Windows
    download is about 800 MB (7.0 was about 600 MB); the first `npm run test:api` took about 7 minutes.
  - **A replica-set URI carries a query string** (`?replicaSet=testset`). `crash.test.js` appended its database name
    to the end of the URI, so its spawned server never connected; it now inserts the name before the query string.
- 2026-12-04, step 6 (#92), Express 5 and hardening:
  - **axe and the CSP.** axe's `preload` fetches the page's stylesheets (Google Fonts) from inside the page, and the
    new `connect-src 'self'` blocked it, failing every a11y scan. The a11y spec runs with Playwright's `bypassCSP`;
    every other spec keeps the CSP enforced, and the console fixture fails on a violation there.
  - **helmet's `upgrade-insecure-requests` is off:** it would upgrade subresources on plain-http localhost (e2e,
    production mode on a dev machine). TLS ends at the proxy.
  - **Error messages that tests pin with odd statuses stay as they are** until their endpoints are redone in steps
    7–8 and 11: "Unauthorized" as 400 on program delete, "User already exists" as 403, "Program does not exist" and
    "Log not found" as 400 on `/api/log/entry`, and an empty-body 404 on `/api/program/update`.
  - An invalid `$regex` from a saved id (#34) is MongoDB error 51091; the handler maps it to 400, without the
    database text.
- 2026-12-04, step 7 design draft (#93), session A's planned stop:
  - **Size check:** the record caps allow a program change of about 72 kb in ASCII, and about 215 kb in a 3-byte
    script, because Zod's string limits count characters. That's past step 6's 100 kb JSON limit, so the draft gives
    `/api/sync` its own 256 kb limit.
  - Zod 4 nests discriminated unions (`type`, then `deleted`), so a tombstone with data and a live change without
    data are both rejected by the schema alone.
- 2026-12-04, step 7 (#93), session B. The user approved all 10 open questions on #93 as drafted. Forced or
  surprising:
  - **The edit guard blocks any command that names `.env`,** including one that only prints whether variables are
    set. `APP_URL` was confirmed instead by the server starting under `npm run dev` (it refuses to start without it).
  - **Contract parsing made some M2 tests pin dead shapes.** Tests that sent incomplete bodies (update without
    `fields`, log create without `entries`) now get the contract's 400, so they send valid bodies; the rewrites are
    listed in PR #120.
  - **`syncPrograms` answers `null` for a saved id with no program.** The first draft of its response schema didn't
    allow it; the schema now does, so behaviour is unchanged until step 11 retires the endpoint.
  - **The empty public library (200 `[]`) exposed a refetch loop.** `programs-list-fetched.jsx` re-ran its fetch
    whenever the list changed, and every `replaceCollection` makes a new array; the 404 used to break the loop. The
    effect now runs once per mount.
  - **The client's prettier import-order plugin parsed only JSX,** so `import type` in `call.ts` failed lint;
    `importOrderParserPlugins` now includes `typescript`. The client tsconfig needs `allowImportingTsExtensions`
    to typecheck shared's `.ts` imports.
  - **dotenv 8's types don't resolve under `nodenext`;** `server/dotenv.d.ts` declares them until dotenv goes (step
    12's dependency bumps).
- 2026-12-04, step 7 merged (PR #120, b71a2af). The reviewer's first pass found that the old programs sync read
  other users' private programs by id; fixed in the PR (scoped read), with three smaller fixes. Follow-up #121.
- 2026-12-04, step 8 (#94), Better Auth. Forced or surprising (the verified facts are in ADR 0024's addendum):
  - **Better Auth skips its origin check under Vitest** (`NODE_ENV=test` or `TEST`). Found by the test-writer;
    `disableOriginCheck: false` makes it explicit.
  - **Better Auth deletes an account without a password when the session is fresh;** a `before` hook requires it.
  - **Playwright's `extraHTTPHeaders` broke Google Fonts:** a per-context `X-Forwarded-For` (to keep each test under
    the sign-up limit) went to fonts.googleapis.com too and failed its CORS preflight, with console errors in 15
    tests. The fixture adds the header to the app's `/api/` requests only, with `context.route`.
  - **Better Auth's client captures `fetch` at import;** `client/src/api/auth.ts` passes a `customFetchImpl` that
    looks `fetch` up per call, so tests can stub it.
  - **The old client deleted the log, list and programs before the password was checked** on account deletion. Now
    one `delete-user` call does it all on the server, after the password check.
  - **Old browsers kept the JWT in persisted state;** a redux-persist migration (version 1) drops `user.token`.
  - `npm run dev` + smoke on the dev database created Better Auth's collections there. The old `users` collection
    is abandoned (ADR 0013); the user is asked to drop it.
- 2026-12-04, step 8 merged (PR #123, 4d1bbfd) after two review rounds. The first found unbounded bodies and names
  on Better Auth's paths, its server errors bypassing our handler, an offline sign-out that only looked signed out,
  and a 100-per-10-s limit on delete-user. The second found case and trailing-slash variants of the path allowlist.
- 2026-12-04, step 9 (#95), sync on the server. Tests first (test-writer, from a written spec), then the code
  (migrator). Forced or surprising:
  - **The old `Program` model and the new records both wanted `programs`.** The old one moved to `legacyPrograms`
    until step 11 (ADR 0021 addendum).
  - **A transaction's session can't run operations in parallel** (MongoDB error 117), so the pull reads the three
    collections one after another.
  - **A flaky 401 right after sign-up** under the full parallel API run, also on step 8's code: #126. It didn't
    reproduce in 1500 sequential sign-ups.
  - Account deletion deletes the user's published copies; asked on #122 whether to anonymise instead.
- 2026-12-04, step 9's review (PR #127), round 1:
  - **High: a retried push of a clamped stamp was clamped again, later, and could overwrite a newer edit.** Records
    now remember the clamped stamps they were sent (ADR 0021 addendum).
  - **The flaky 401 after sign-up (#126) was our test helper.** Better Auth runs sign-up in a MongoDB transaction that
    the driver retries on a transient error (a lock timeout under load). The retried answer sets the session cookie
    twice, first for the attempt that was rolled back. A browser keeps the last cookie; `cookieHeader()` sent both, and
    Better Auth read the first. Found by logging, at a 401, whether the cookie's token existed in any database: it
    didn't, while the user and one other session did. With the helper keeping cookies as a browser does, 4 of 4
    full API runs passed, against 1 of 3 before.
  - **Prettier at the root has no config:** run it as `npx prettier --config client/.prettierrc.js`. The test files
    aren't prettier-formatted, so don't run it on them.
- 2026-12-04, step 9's review, round 2: the list of the last 20 clamped stamps still let a retry win. It missed an older
  change dropped within one request, and 21 clamped edits in one push overran it. It was replaced by the highest
  clamped stamp per device (ADR 0021 addendum). A cursor beyond the counter now resets to 0. That changes a comment in
  the contract approved on #93 and ADR 0020's addendum; noted on #93 and #96.
- 2026-12-04, **the first usage-limit stop in session B:** the 5-hour limit cut the run off during step 9's review
  fixes, which hadn't started. The fix plan was posted on PR #127 first. After the reset the run resumed from that
  plan with nothing lost; no subagent was running at the time.
- 2026-12-04, step 10 (#96): tests first for the data layer and the sync service (test-writer). The tests were
  checked against a throwaway reference implementation, which the implementer then reviewed and finished. The UI
  migration followed in a second run (migrator). Forced or surprising:
  - **A fresh device could reset an account.** Pushing every local record on sign-in would let a never-used device's
    starter program and settings win last-write-wins, because their stamps are newer. First fixed by dropping an
    unchanged starter; the review found that missed a device with any log entry, so the defaults now carry a floor
    stamp (wall 0) instead.
  - **Signing in as another user would have merged the previous account's data into the new one.** The device now
    remembers its account (`meta.accountId`) and clears first.
  - **Dexie throws `PrematureCommitError`** when a transaction's scope function returns a native promise from a plain
    arrow function; the write path wraps it as `async () => fn()`.
  - **`fake-indexeddb/auto` must load before Dexie.** The import sorter moved it, so it now sits in its own first
    setup file.
- 2026-12-04, step 10's review (PR #129), round 1, all fixed with tests:
  - **High:**
    - Data could still cross accounts: at startup with another user's session, and in the window before a join
      cleared the old data. Sync is now gated on `meta.accountId` equalling the session's user.
    - The fresh-stamped defaults could overwrite an account's edited ones.
    - One record the server refused blocked all syncing.
  - **Medium:**
    - A stuck outbox entry when a pulled change won.
    - Clearing while a sync was running.
  - **Low:** no timeout on sync requests.
- 2026-12-04, step 11 (#97):
  - Removed the old endpoints, models and M2 tests. Their expected-fail tests (#34, #35, #40, #41, #65) are retired,
    not flipped, because the code they pinned is gone: #35 is superseded by per-user ids, #41 by `strict: "throw"`,
    #65 by the unique indexes (tested in `sync.test.js`), #34 by no `$regex` code and the ESLint rule, #40 by the old
    sync code. The `51091` (invalid `$regex`) branch of the error handler went with them.
  - A wrong method on an allowed Better Auth path (`GET /api/auth/sign-in/email`) wrote a rate-limit row; `app.ts`
    now answers it with the JSON 404 before Better Auth (`AUTH_METHODS` in `server/auth.ts`).
  - `client/test/unit/call.test.js` used the removed endpoints; it declares a path-parameter endpoint of its own now.
  - The smoke script was run against a server on :5077 with an in-memory replica set and passed.
  - The review found three tests still posting to removed paths (`/api/log/*`): the body-parser tests passed only
    because the global parser runs before the 404, and the log-redaction test's `not.toBe(401)` passed whatever the
    cookie did. They now use live endpoints; the 413 tests use sign-in, the only path left with the default limit.
- 2026-12-04, step 12 (#98):
  - The client went to TypeScript in five groups (migrator, one commit each, typecheck and tests after each).
    `allowJs` and `checkJs` are gone from `tsconfig.base.json`; `strict` was already on everywhere.
  - #46: compression 1.7.4 → 1.8.2 (its `on-headers` advisory, high). proxy-addr is 2.0.8; path-to-regexp is 8.4.2
    under Express 5; minimatch is 11.0.10; `ws` and `node-forge` left with Create React App.
  - `npm audit` still reports lodash (high) through `concurrently` 3.6.1 and the import-sort Prettier plugin, both dev
    tools; not named in the M4 plan, so filed as #131 for approval. `dotenv` 8 → 18 isn't a blocker; left too.
  - `test/api/crash.test.js` failed once in a full run: it joined every Set-Cookie of the sign-up answer, the #126
    pattern (a retried sign-up transaction sets the session cookie twice). It and `auth.test.js` now use the shared
    browser-style `cookieHeader` (`test/api/cookies.js`), which takes supertest and fetch responses.
- 2026-12-04, the final M4 review (reviewer, Opus, xhigh, on `main...m4`):
  - **High, fixed:** a sign-in with a body before MongoDB had connected ended the process. `getAuth()` threw its 503
    inside the body parser's callback, outside Express's try, so the error was uncaught. It now goes to `next()`.
    `crash.test.js` starts the real server against an unreachable MongoDB; the test failed before the fix (the
    process exited) and passes after it.
  - Removed dead code left by step 11: the contract's `orNoContent` (the old sync endpoints' 204) and `UserId`, and
    the unused `@types/supertest`.
  - Filed for later: per-user quotas on sync and publishing (before the public deploy), the clamped-stamp echo on
    a fast device, the lint rules CRA's preset had, and type-checking the TypeScript test files.
  - `node scripts/smoke.mjs` passed against `npm run dev` (dev database, through :5000 and the :3000 proxy).

## M4 close (2026-12-04)
- **Conflict on #139 (m4 → main):** the same STATUS change landed twice, as #109 on `main` and #110 on `m4`. Later
  `m4` commits rewrote those lines, so the 3-way merge conflicted in `docs/STATUS.md` only. #140 restored STATUS on
  `main` to the branch-point text. That rewrote no history; rebasing `m4` would have needed a force-push.
- **Merge method:** the user allowed rebase-merge in the repo and `main`'s ruleset (`guard-merge.mjs` blocks Claude's
  `gh api PATCH`), then rebase-merged #139, so `main` has one commit per step. Rebase stays allowed; squash is the
  default and rebase is for integration branches ([ADR 0029](decisions/0029-merge-methods.md)).
- **After the merge:** the `main` push run 47435163150 passed every job. On a fresh `npm ci` checkout of `main`,
  typecheck, lint, 631 tests, the build and 22 e2e tests passed. The merge closed every "Closes" issue and epic #28.
- **Surprise:** the user-level `guard-edit.mjs` blocks writes anywhere under `~/.claude/`, including plan-mode plan
  files, so a plan can't be saved while the guards are installed.

## Post-M4 configuration (2026-12-05)
- 2026-12-05, audit: Claude audited the AI setup against the `/doctor prompt-audit` output and #104. The approved
  proposal, with the token inventory and the `/context` baseline, is on
  [#104](https://github.com/Sebsterio/workout-optimizer/issues/104#issuecomment-7437034427).
  - User decisions: CLAUDE.md takes ADR 0029's merge wording; "ask before" gets the narrower wording; artifacts,
    claude.ai connectors and synced claude.ai skills are turned off for this project; integration branches are named
    `run/<milestone>`.
  - The user-level guards were already uninstalled (`~/.claude/hooks/` empty, no hooks in user settings).
- 2026-12-05, STATUS trimmed to a snapshot of at most 30 lines and M4 archived in ROADMAP-ARCHIVE. The evidence that
  left STATUS: on a fresh `npm ci` of `main` (Node 26.14), typecheck and lint were clean, `npm test` passed 631 tests
  in 40 files, `client-build` succeeded, `test:e2e` passed 22 tests and `npm audit --omit=dev` found 0
  vulnerabilities; `client/src` had no `.js`/`.jsx` files and no expected-fail tests remained. The open decisions on
  `migrator.md` and the "ask before" scope were settled by the proposal above.
- 2026-12-05, the restructure (#143–#150, all merged; the user applied the `run/**` ruleset and deleted the `m4` one):
  - **The guard hooks' reviews found real bypasses.** Two reviewer rounds (Opus, xhigh) on #145 found `.env` reads
    through the new grep-pattern exemption, and an older one: `withoutHeredocs` dropped the rest of the `<<TAG` line, so
    `cat <<'EOF' ; git push --force origin main` passed all three guards. Fixed with regression tests; the remaining
    shell-heuristic limits are #151. Lesson kept in the reviewer agent: re-review after fixing a high finding.
  - **CLAUDE.md didn't shrink:** 8,006 bytes against 7,549. The plan projected about 5,000, but the new stack and the
    decided rule lines add text; the per-session saving comes from turning off artifacts, connectors and synced skills.

## Spec alignment session (2026-12-05)
- 2026-12-05, **the rows regression and how it was found.** The user wrote a functional spec (`docs/spec/`, PR #156)
  because agents had derived the product from the code. In the Tracker interview, the user described an exercise
  (now "entry") as a list of rows (now "lines"), each with New log / New plan and a remove button. M4 had replaced it
  with one flat `params` record, and Done had become a program param.
  - Three surveys (2 explorers on Sonnet, 1 scout on Haiku) and `git show 98af34e:<file>` traced it. The rows were
    lost in the docs before any code: ADR 0021:44 wrote a log entry as `{ date, fieldId, level, params }`, ADR 0020's
    wire format (approved on #93) made `params` one record, and ADR 0022:65 recorded "one value per param, instead of
    rows of 'sets'" as a consequence. Nobody asked whether rows were intended.
  - In 98af34e, `done` was a reserved param that each row's Add buttons set, and completion was counted over the rows.
    M4 kept `done` as a visible checkbox and computed done/partial/planned across all checkbox params instead.
  - The tests passed because test-writer's characterization mode tests "what the code does today", and test-first
    works "from the issue or the ADR": neither had a source of intent. Fix: the spec is authoritative for agents
    (separate PR), and every test cites a spec ID.
- 2026-12-05, user decisions in the session (all recorded in `docs/spec/`):
  - the Protocols spec (P-1 to P-33), including Add target, hiding, archiving or deleting a target, sources, and the
    republish permission;
  - the renames (protocol, target, entry, line, metric, recovery, guest mode, library), applied everywhere in one PR,
    the wire format included; "Target" was chosen because "focus" collides with keyboard focus in code;
  - the test-relevant gaps (M-21 level snapshot, M-22 empty entries, an Undo toast instead of a delete confirmation,
    metric values as whole numbers 0 to 99, at most 3 lines per cell).
- 2026-12-05: M4a (epic #165, issues #158–#164) was inserted before M4b. The library items (P-9, P-14, P-32) moved to
  M6.
- 2026-12-05, the user's corrections after the session: metric values are whole numbers from 0 to 999, not 0 to 99
  (P-27, M-4); the Undo toast also has a Dismiss button (M-17); Quick level is a Tracker mode (Q-1).

## M4a
- 2026-12-05: ADR 0032, the entry model (#158), written in an attended session. The user's decisions, all recorded
  in `docs/spec/` and the ADR:
  - lines have no ids (sync merges whole entries);
  - a line can lack a value (a metric added later, or an emptied number box); the cell shows `?`, as in `3-?-20`.
    Claude first offered `-`, which collides with T-8's `-` separator, and asked again;
  - a level the target no longer has shows as Custom, prefilled, and keeps its `levelId`;
  - at most 20 sources; an import past 20 drops the oldest after the first.
  - Claude's own choice, as the brief asked: the republish permission lives on each source, so imports and duplicates
    inherit it with the sources.
- 2026-12-05: the reviewer (xhigh) on ADR 0032 found that Claude's cap of 8 values per line silently dropped values
  that M-21 keeps, and that a protocol full of control characters (6 bytes each in JSON) passes the 256 kB body limit.
  The user's decisions: at most 32 values per line, and Save refuses past it rather than drop any; labelling the
  entries of archived targets in statistics waits for M6 (#168), so nothing stores their definitions until then.
  The schemas now refuse control characters and lone surrogates, account names included (derived; the second review
  pass found the surrogates and the names).
- 2026-12-05, the user's corrections after the PR opened (#169): a line holds at most 3 values besides Done, so a
  target has at most 3 metrics (P-27, from 4), and saving an entry drops the values of removed metrics (M-21); this
  replaces the cap of 32. The dev database isn't dropped at the run's stops: the user connects a fresh one, with a new
  account, after the run.
- 2026-12-10: M4a run, step #159 (renames). The guard hook refused the runbook's `node .claude/hooks/run.mjs status`
  (`node` on a guardrail path), so the run's parameters came from the start message; reported on #170. A lapsed
  subscription stopped the session and the migrator mid-step with the work uncommitted: it was saved as a checkpoint
  commit and the migrator resumed by SendMessage, then re-ran the whole verification. Lesson: have agents commit as
  they go, not at the end.
- 2026-12-10, #159 decisions within the issue: the level button's "Rest:" and the modal's "Intensity and rest" now
  read "Recovery" (general.md, Naming, avoids "rest"). `MetricId` waits for #161, which defines it (ADR 0032); the
  entry's values stay keyed by `LocalId`. The legacy `/edit-program` redirect keeps its old URL, and the Dexie
  version-1 declaration keeps the old table names, which version 2 deletes. `log.ts`, `log-utils.ts` and `logChange`
  keep their names: the issue doesn't list them.
- 2026-12-10: M4a run, step #160 (acceptance tests). The user's answers at the stop after #159: #164 updates the
  spec's "today" notes, #161 renames `log.ts`, `log-utils.ts` and `logChange`, and the guard-edit fix for
  `run.mjs status` is the user's (diff on #170). The tests fix a contract for #161–#163 (data-layer signatures,
  accessible names, `data-level`/`data-tail`/`data-line`), listed in PR #172. CI's test-guard failed the first push:
  Prettier wraps an `it.fails(` whose title doesn't fit in 100 columns, so `"#<n>: …"` lands on the next line and the
  guard's one-line check calls it unlinked. Fixed by shortening the 61 titles. Lesson: keep expected-fail titles short
  enough to stay on the `it.fails(` line.
- 2026-12-10: M4a run, step #161 (the entry model). Built in three phases by the migrator: shared schemas and server,
  the Dexie data layer (version 3), then a minimal UI bridge so the current modal, cells and editor read and write the
  new shapes until #162 and #163 (its rules are in the PR). Decisions beyond ADR 0032, all in the PR: the string rule
  is checked before trimming; a protocol whose targets are all hidden publishes with no targets; Source names aren't
  trimmed (they copy stored values); Dexie version 3 has only an upgrade and inherits version 2's stores. The T-7/T-9
  tail precedence moved here from #162 in #160's review. `getDetailsString` became `formatLine`, one line at a time,
  keeping today's format (T-8).
- 2026-12-10: M4a run, step #162 (Entry modal, cells, Duplicate). The user's reply to the stop after #161 (P-31) wasn't
  on #161 when the run resumed; #162 doesn't depend on it, so it went ahead and the question is re-checked before #163
  (noted on #161). The 70 component and 6 e2e acceptance tests passed as written; only selectors outside them changed.
  Spec over test: `entry-utils.test.ts` expected `formatLine` to return "" for a line with no current metric's value,
  but T-8 shows a missing value as `?` (`?-?-?`), so that assertion now follows T-8. `getCompletion` (one completion
  class per cell) went with the bridge: T-8 styles each line as a log or a plan.
- 2026-12-10: M4a run, step #163 (protocol editor). P-31 had no answer on #161; rather than add a server rule the spec
  doesn't state, today's behaviour stays and the question goes to the final PR (noted on #161). Decisions within the
  issue: a blank target from Add target lives only in the editor until Save (Cancel discards it); Up and Down step over
  hidden targets, which keep their places; Reset (P-7) asks like Delete; the editors' text inputs drop control
  characters through one `cleanText` (ADR 0032), which the Entry modal's notes now use too. Three older tests asserted
  what P-17, P-21 and P-6 contradict (a new target first, deletes without asking); they now follow the spec. The guard
  hook flagged this job's scratch file under `~/.claude/jobs/` as a guardrail file (reported on #170).
- 2026-12-10: M4a run, step #164 (clean-up). Test titles: 73 titles in 14 suites now start with the spec ID they
  check. Suites of sign-in, accounts and sync keep their titles: the spec puts those out of scope (spec README), so
  there's no ID to cite. Tests of behaviour the spec doesn't state (route gating, not-found views, fallbacks, ties)
  stay untagged and are listed for the user in #164's PR. Nothing was renamed or shortened (the user's rule on #170).
  The obsolete completion tests #164 names went in #162. The old names survive only in Dexie's version-1 store
  definition and the upgrade test that seeds it, which an upgrade needs. ADRs 0020 to 0022 already pointed at
  ADR 0032 (#158); the spec's Concepts table now has one "In the code" column (option (b) on #159).
- 2026-12-10: M4a run, end-of-run review (reviewer at xhigh on `main...run/m4a`): approve, all findings low. Fixed in
  a fix PR: level and metric ids can't be names every object inherits (`constructor`, `__proto__`: a line's values are
  keyed by them), and the icon lookup reads own keys only; saving a library protocol again no longer overwrites the
  user's edits (P-13); `putEntry` refuses data that doesn't match its key; #159's rename had turned the retired
  `/api/programs/public` in a test into a path that never existed, and "field" (a form field) into "target" in four
  titles. The rest went to a follow-up issue (spec questions and clean-ups).
- 2026-12-11: M4a closed. `run/m4a` was rebase-merged as #182 (after #181, the whole-branch review fixes); the run
  was ended (`run.mjs end`: marker, user-level guards and notes gone), the M4a plan moved to ROADMAP-ARCHIVE.md, #170
  (no guardrail changes were needed) and the milestone closed. #176, #178 and #180 stay open as the user's spec questions.
