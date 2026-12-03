# Status

Last updated: 2026-12-03

A snapshot of the current state: rewrite it when the state changes, don't append to it. History is in
[LOG.md](LOG.md).

## Current state
- **Milestone:** M3 (stack decisions) started 2026-12-03.
  - Research is done.
  - Round 1 (#73): ADRs 0016–0019 are accepted, and spike B is done.
  - Round 2 (#74): ADRs 0020–0022 are accepted, and spike A (#75) is done. MongoDB stays (the user's call; Claude
    had recommended Postgres).
  - Round 3 (#76): ADRs 0023–0024 are accepted. Password reset by email is in v1, with the email provider account
    created by the user in M5 or M6.
  - Round 4 (#77): ADRs 0025–0027 are accepted.
    - Design tokens move out of M4 into a new milestone, M4b (UI and design tokens), which is planned when M4 closes.
    - ADR 0003's timing is amended.
  - Step 7 (#78) is done.
    - The reviewer agent found 15 issues across the ADRs, and they are fixed.
    - M4 is split into 12 ordered issues, #87–#98, with the checklist in epic #28.
    - #39 moved to M4.
  - Next: the close-out (#79).
- **Build:** on Node 26.14, `npm ci`, `npm ci --prefix client` and `npm run client-build` pass, locally and in CI
  (`install-build`). `npm run dev` and production mode run, and `node scripts/smoke.mjs` passes against both. Client
  lint (ESLint and stylelint) is clean.
- **Tests** (characterization, M2; commands in the README "Testing" section):
  - Vitest, `npm test`:
    - API tests, `test/api`: all 19 endpoints and a route inventory, against an in-memory MongoDB 7.0.48;
    - client unit tests, `client/test/unit`.
  - Playwright, `npm run test:e2e`: 5 core flows against the production build, plus label and #54 checks.
  - Expected-fail tests (Vitest `it.fails`, Playwright `test.fail()`) name and link every open bug and security
    issue: #32–#44, #54, #65, #66.
  - CI runs `test` and `e2e` under `ci-pass`, about 1.5–2 minutes in all, with the MongoDB and browser binaries
    cached.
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
  the default `test` database. It holds one public program left from the M1 check: "M1 check program" by Guest.

## Next step
M3 close-out (#79):
- PRODUCT.md updates;
- the user runs `/doctor prompt-audit`, and Claude audits the instructions;
- STATUS is rewritten, and M3 is archived.

Then M4 starts with step 1 (#87). The research briefs live
only in the session that ran them; the facts each ADR relies on are cited in the ADR itself.

## Open decisions (the user's)
Flags from the M1 and M2 prompt audits, left unedited:
- `CLAUDE.md:17` "creating external accounts or resources" is broader than ADR 0011 ("creating accounts, adding new
  tools"). It doesn't say whether GitHub issues and milestones count; so far Claude has treated them as routine.

## Known issues
Tracked on GitHub: [bugs](https://github.com/Sebsterio/workout-optimizer/issues?q=is%3Aopen+label%3Abug) and
[security](https://github.com/Sebsterio/workout-optimizer/issues?q=is%3Aopen+label%3Asecurity) issues. Security issues
must be fixed before any public deploy.
