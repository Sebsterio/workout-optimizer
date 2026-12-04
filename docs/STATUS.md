# Status

Last updated: 2026-12-04

A snapshot of the current state: rewrite it when the state changes, don't append to it. History is in
[LOG.md](LOG.md).

## Current state
- **Milestone:** M4 (migration, epic #28) is done. PR #139 was rebase-merged into `main` on 2026-12-04, with one commit
  per step. CI on `main` is green (run 47435163150), and #28 and every issue #139 lists are closed. **Next milestone:
  M4b** (UI and design tokens, epic #85).
- **Stack:** TypeScript 6 in npm workspaces (`client`, `server`, `shared`). The client is Vite 8, React 19.3 and React
  Router 8, on Dexie with its own per-record sync. The server is Express 5 with a shared Zod contract, Better Auth
  cookie sessions, and Mongoose 9 on MongoDB 8. Decisions are in ADRs 0016–0029 ([index](decisions/README.md)).
- **Verified on `main`** (fresh `npm ci`, Node 26.14): typecheck and lint are clean, `npm test` passes 631 tests in
  40 files, `client-build` succeeds, `test:e2e` passes 22 tests, and `npm audit --omit=dev` finds 0 vulnerabilities.
  There are no `.js`/`.jsx` files in `client/src` and no expected-fail tests.
- **Merging** ([ADR 0029](decisions/0029-merge-methods.md)): `main` allows squash (the default) and rebase (for
  integration branches like `m4`).

## Next step
The next session handles configuration, before M4b starts:
- apply the #104 diffs (CLAUDE.md, `.claude/agents/*`, `.claude/settings.json`, `.env.example`, `ci.yml`), plus the
  CLAUDE.md merge-method lines from ADR 0029;
- uninstall the user-level guards: `node .claude/hooks/install-user-guards.mjs --uninstall`;
- `/doctor prompt-audit`, then prune CLAUDE.md, `.claude/` and `docs/`; archive M4 in the ROADMAP;
- replace the dev database (the old collections are not migrated).

## Open follow-ups
- M4 leftovers: #104 (guardrail diffs), #125 (health-check ping timeout test), #128 (cap log-entry params).
- Security, before the public deploy (M5): #134 (per-user rate limits and quotas on sync and publishing).
- Sync: #135 (a device clock more than 60 s fast, M6).
- Tooling: #131 (dev-only lodash advisory), #133 (tighten client type casts), #136 (restore CRA's lint rules), #137
  (type-check the TypeScript test files).
- M4b: #114 (colour contrast, pinned by the axe scans).

## Open decisions (the user's)
- `.claude/agents/migrator.md:3` names M4 in its description; drop it now that M4 is closed (M3 audit).
- `CLAUDE.md:17` "creating external accounts or resources" is broader than ADR 0011. It doesn't say whether GitHub
  issues and milestones count; so far Claude has treated them as routine.
- Deleting the leftover spike folder `C:/wo-spike-toolchain`.

## Known issues
Tracked on GitHub: [bugs](https://github.com/Sebsterio/workout-optimizer/issues?q=is%3Aopen+label%3Abug) and
[security](https://github.com/Sebsterio/workout-optimizer/issues?q=is%3Aopen+label%3Asecurity) issues. Security issues
must be fixed before any public deploy.
