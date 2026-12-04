# Status

Last updated: 2026-12-04

A snapshot of the current state: rewrite it when the state changes, don't append to it. History is in
[LOG.md](LOG.md).

## Current state
- **Milestone:** M4 (migration) is running unattended on the `m4` branch (ADR 0028), session B (steps 7–12). M3 is
  done, prompt audit included (#79).
- **M4 progress:** step 1 (#87, workspaces and TypeScript scaffolding) is done: npm workspaces `client`, `server`,
  `shared` with one root lockfile; ESM in the root, `server` and `shared` (the client follows with Vite in step 2);
  TypeScript 6.0.3 configs and `npm run typecheck`; the server runs `server/server.js` with `node --watch` in dev.
  Step 2 (#88) is done: Vite 8 replaces Create React App (dev on :3000 proxying `/api`, output `client/dist`, the
  `@/` alias for `client/src`); the root `eslint.config.js` (ESLint 10, typescript-eslint) lints every workspace, and
  stylelint 18 lints the client's styles; the client is ESM.
  Step 3 (#89) is done: React 19.3 (`createRoot`, StrictMode) with react-redux 9; enzyme and react-transition-group
  are gone; a Vitest `component` project (jsdom, Testing Library 16, MSW 3) tests each core page's container; every
  e2e test fails on console errors or page errors (`test/e2e/fixtures.js`); axe scans each core page
  (`test/e2e/z-a11y.spec.js`). Fixed: #66 (labels), #115 (scroll regions). Pinned for M4b: #114 (colour contrast).
  Step 4 (#90) is done: React Router 8 (declarative) with the route table in `client/src/routes/routes.jsx`, start and
  account guards as layout routes, an error boundary per page, a not-found view, and the editor at
  `/programs/:programId/edit` (the URL is the only record of which program is edited). Fixed: #54. One request of
  #44 (`/api/program/update`) is absolute now; #44 stays open for step 7.
  Step 5 (#91) is done: Mongoose 9.13; the API and e2e tests run on a single-node MongoDB 8.0.38 replica set
  (transactions; a 60 s launch timeout).
  Step 6 (#92) is done: Express 5.3; one error handler answering `{ error: { code, message } }`; JSON 404 for
  unknown `/api/*`; helmet 8 with a CSP; a 100 kb JSON limit; `TRUST_PROXY_HOPS`; `GET /api/health`; pino-http logs
  with redaction; `cors`, `body-parser` and `morgan` removed. Fixes #38; the CORS and headers part of #36 and the
  error-detail part of #37 are done (both stay open for step 8).
  Step 7 (#93) is done (PR #120): the shared Zod contract (`shared/src/contract.ts`, `endpoints.ts`) declared all 20
  endpoints (today: health, sync and the library), and `server/route.ts` mounts each one (Origin check against `APP_URL`, session, Zod parsing with a 400
  naming the failing `fields`, then the handler; responses checked outside production). The server is TypeScript run
  directly by Node 26. The client calls the API through `client/src/api/call.ts` (fetch; axios removed) with absolute
  paths. ESLint forbids a non-literal `RegExp`. The public library answers 200 `[]` when empty. Fixed: #32, #33, #44.
  The sync wire format (`shared/src/sync.ts`) is approved for steps 9–10.
  Step 8 (#94) is done: Better Auth 1.7.29 (`server/auth.ts`) at `/api/auth/*` with httpOnly cookie sessions in
  MongoDB, rate limits stored in MongoDB, the client IP from `req.ip` only, and account deletion that asks for the
  password and clears our collections in one transaction. `BETTER_AUTH_SECRET` replaces `JWT_SECRET`; jsonwebtoken
  and bcryptjs are gone. The client uses Better Auth's client (`client/src/api/auth.ts`); no token is kept in
  client storage. Server logs (startup and Better Auth's) go through pino. Fixed: #36, #37 (sign-in), #39.
  Facts verified on MongoDB are in ADR 0024's addendum. Follow-ups: #121, #122, #124, #125.
  Step 9 (#95) is done: the sync data model (`programs`, `logEntries`, `settings`, `syncCounters`, `publicPrograms`;
  `strict: "throw"`, unique `{ userId, id }`), `POST /api/sync` (a push transaction with the counter first, a 60 s
  stamp clamp, duplicates and stale changes ignored, a snapshot pull in pages) and the public library at
  `/api/library`, with the hybrid logical clock in `shared/src/hlc.ts`. Spike A's scenarios are API tests. The old
  endpoints still serve today's client (their `Program` model now uses `legacyPrograms`). The flaky 401 after sign-up
  (#126) was a test-helper bug, fixed in step 9. Follow-up: #128 (cap log-entry params).
  Step 10 (#96) is done: the client runs on Dexie (`client/src/data/`) with the sync service, and Redux and its
  packages are gone. The UI follows the record model (field ids, one value per param, icon keys, local dates).
  Joining an account merges local data, but a device last used by another account clears first. An expired session
  keeps local data (#124). The end-to-end suite has a two-browser sync test.
  Step 11 (#97) is done: the log, program, programs and programs-list endpoints, their models (`Log`, `Program`,
  `ProgramsList`) and their M2 tests are gone; the contract lists health, sync and the library, and auth is Better
  Auth's. A wrong method on an allowed Better Auth path now gets the JSON 404 before Better Auth. The smoke script
  uses the new API.
  Step 12 (#98) is done: the client is TypeScript (no `.js`/`.jsx` left in `client/src`), `allowJs` is off and
  `strict` holds in every workspace. #46's deferred dependencies are current or gone (compression bumped to 1.8.2).
  The final review of `main...m4` found one high issue (a sign-in before MongoDB connected ended the process), fixed
  in its own PR. Next: the user merges the m4 → main PR.
- **Stack decided** (ADRs 0016–0027, [index](decisions/README.md)):
  - TypeScript 6 in npm workspaces (`client`, `server`, `shared`), with Zod schemas shared by client and server.
  - Vite 8, React 19 and React Router 8.
  - Dexie (IndexedDB) as the client store, with TanStack Query for server-only data. Redux goes.
  - Our own per-record sync, on MongoDB (Atlas free tier, Mongoose 9).
  - Express 5 with a shared Zod contract, and Better Auth with cookie sessions.
  - Vitest and Playwright, plus Testing Library, MSW and axe.
  - vite-plugin-pwa for the PWA (built in M6).
  - Plain CSS tokens in M4b.
- **Roadmap changes from M3:**
  - A new milestone, M4b (UI and design tokens, #85), sits between M4 and M5.
  - Account deletion (#39) moved to M4.
  - Password reset by email is in v1 and built in M6.
- **M4 plan:** 12 ordered issues, #87–#98, listed in epic #28. Every open bug and security issue is mapped to the step
  that closes it.
- **Build:** on Node 26.14, one root `npm ci`, `npm run typecheck`, `npm run lint` and `npm run client-build` (Vite)
  pass, locally and in CI. `node scripts/smoke.mjs` passes against `npm run dev`, also through the :3000 proxy.
- **Tests** (from M2, extended in M4; commands in the README "Testing" section):
  - Vitest, `npm test`:
    - API tests, `test/api`: health, sync, the library and the Better Auth paths, the contract (`contract.test.js`) and a route inventory, against an in-memory MongoDB 8.0.38 replica set (M4 step 5);
    - client unit tests, `client/test/unit`;
    - component tests, `client/test/component` (jsdom, Testing Library, MSW; M4 step 3).
  - Playwright, `npm run test:e2e`: 5 core flows against the production build, plus label and #54 checks, axe scans
    of each core page, and a console fixture that fails a test on any console error or page error.
  - Expected-fail tests (Vitest `it.fails`, Playwright `test.fail()`) name and link every open bug and security
    issue: none are left in Vitest (the old endpoints' #34, #35, #40, #41 and #65 were retired with them in step 11). The axe scans pin #114 (colour contrast, M4b) as a known violation. Fixed issues' tests are plain tests now.
  - CI runs `test` and `e2e` under `ci-pass`, with the MongoDB binary cached. `e2e` runs in Playwright's container
    image, tagged from the lockfile, so nothing is installed with apt. Docs-only PRs skip install-build, test and e2e.
- **Dependencies** (after M4 step 12): `npm audit` reports one finding, lodash (high) through the dev tools
  `concurrently` 3.6.1 and the client's import-sort Prettier plugin; nothing that ships (#131, waits for approval).
  `npm outdated` lists 7, all left for after M4: `concurrently` 3 → 10, `dotenv` 8 → 18, TypeScript 6 → 7,
  `eslint-config-prettier` 9 → 10, the import-sort plugin 4 → 6, and two patch or minor updates.
- **Repo:**
  - Public on GitHub, MIT license. Default branch is `main` (renamed from `master`).
  - Tags on the remote: `archive/theme-js-2024` (520de02), `archive/glass-ui-2024` (b87cd1e), `legacy-2020` (98af34e).
- **Secrets:** no live credentials in history. The old `config/default.json` in commit 951ac44 was treated as exposed;
  `JWT_SECRET` is rotated and the old database deleted or re-passworded
  ([ADR 0012](decisions/0012-repo-housekeeping-and-secrets.md)).
- **Local environment:** the root `.env` holds `MONGO_URI`, `APP_URL` and `BETTER_AUTH_SECRET` (the server starts with them; values not read); `client/.env` holds `ESLINT_USE_FLAT_CONFIG`,
  which nothing needs. Values were not read. `MONGO_URI` connects to the new dev database (#16), whose URI names no database, so data goes to
  the default `test` database. It holds one public program left from the M1 check: "M1 check program" by Guest.

- **M4 run setup** ([ADR 0028](decisions/0028-m4-integration-branch.md)), done on 2026-12-03:
  - the integration branch `m4` and its ruleset (`.github/rulesets/m4.json`) are live;
  - guard hooks for merges, pushes and guardrail edits, with tests; the user-level copies are installed;
  - the `m4-run` runbook skill;
  - CI: lint, typecheck, test-guard and hooks jobs, and a run on every push to `m4`;
  - "Plan review additions" on #87–#98, from a fresh-context review of the plan;
  - live checks passed: a push to `m4` and a write to `.github/` are blocked, an app-code PR into `main` is
    refused, and a docs-only PR into `m4` merged with CI green on the `m4` push run. The guardrail-path refusal
    on a real PR is covered by tests only (#104).

## Next step
- The user reviews and merges the m4 → main PR. Its merge method needs settling first: ADR 0028 says rebase-merge, but
  the repo and `main`'s ruleset allow squash only. Then: the #104 diffs, `/doctor prompt-audit`, and
  `node .claude/hooks/install-user-guards.mjs --uninstall`.
- **The first usage-limit reset (session B, step 9):** the limit stopped the run between review rounds, so no
  subagent was running and no request was waiting. After the reset the run resumed from the fix plan posted on PR #127
  with nothing lost. The retry watchdog itself wasn't exercised.
- Waiting on the user:
  - the CLAUDE.md and `.claude/agents/*` updates posted as diffs on #104 (one root `npm ci`, `client/build` →
    `client/dist`, the lint command, and step 7's server layout and `APP_URL` in `.env.example`);
  - deleting the leftover spike folder `C:/wo-spike-toolchain`;
  - dropping the old `users` collection from the dev database (JWT-era accounts, abandoned by ADR 0013; Claude
    doesn't delete dev data). `JWT_SECRET` can go from the root `.env`;
  - dropping the old `programs`, `logs` and `programs-lists` collections from the dev database (step 9). The new
    sync records use the `programs` name, and old documents there can stop its unique index from being built.

## Open decisions (the user's)
Flags from the prompt audits, left unedited:
- `.claude/agents/migrator.md:3` names M4 in its description; drop it when M4 closes (M3 audit, low confidence).
- `CLAUDE.md:17` "creating external accounts or resources" is broader than ADR 0011 ("creating accounts, adding new
  tools"). It doesn't say whether GitHub issues and milestones count; so far Claude has treated them as routine.

## Known issues
Tracked on GitHub: [bugs](https://github.com/Sebsterio/workout-optimizer/issues?q=is%3Aopen+label%3Abug) and
[security](https://github.com/Sebsterio/workout-optimizer/issues?q=is%3Aopen+label%3Asecurity) issues. Security issues
must be fixed before any public deploy.
