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
  - Round 3 (#76) was decided in chat; ADRs 0023–0024 are being written. The decisions:
    - Express 5;
    - a shared Zod API contract;
    - Better Auth with cookie sessions;
    - password reset by email in v1.
  - Round 4 (#77) is next.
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
M3 round 4 (#77): the router, PWA tooling and the styling-token contract. Then the consistency review and the M4
split (#78), following [ROADMAP.md](ROADMAP.md#m3-stack-decisions-made-together). The research briefs live
only in the session that ran them; the facts each ADR relies on are cited in the ADR itself.

## Open decisions (the user's)
Flags from the M1 and M2 prompt audits, left unedited:
- `CLAUDE.md:17` "creating external accounts or resources" is broader than ADR 0011 ("creating accounts, adding new
  tools"). It doesn't say whether GitHub issues and milestones count; so far Claude has treated them as routine.

## Known issues
Tracked on GitHub: [bugs](https://github.com/Sebsterio/workout-optimizer/issues?q=is%3Aopen+label%3Abug) and
[security](https://github.com/Sebsterio/workout-optimizer/issues?q=is%3Aopen+label%3Asecurity) issues. Security issues
must be fixed before any public deploy.
