# Status

Last updated: 2026-12-05

A snapshot of the current state, at most 30 lines: rewrite it when the state changes, don't append to it. History,
including the evidence behind each line, is in [LOG.md](LOG.md).

## Current state
- **Milestone:** M4 (migration, epic #28) closed on 2026-12-04; `main` is green. **Next: M4b** (UI and tokens, #85).
- **Stack:** TypeScript 6 npm workspaces (`client`, `server`, `shared`): Vite 8, React 19.3, React Router 8, Dexie with
  per-record sync; Express 5, a shared Zod contract, Better Auth, Mongoose 9 on MongoDB 8 ([ADRs](decisions/README.md)).

## Next step
Plan M4b (epic #85) with the user: detail its ROADMAP section and decide whether it runs unattended on `run/m4b`
([checklist](milestone-runs.md), ADR 0030). Also replace the dev database (the old collections are not migrated).

## Open follow-ups
- M4 leftovers: #125 (health-check ping timeout test), #128 (cap log-entry params).
- Before the public deploy (M5): #134 (per-user rate limits and quotas). M6: #135 (a device clock > 60 s fast).
- Tooling: #131, #133, #136, #137; guard-hook heuristic gaps #151. M4b: #114 (colour contrast).

## Open decisions (the user's)
- Deleting the leftover spike folder `C:/wo-spike-toolchain`.

## Known issues
Tracked on GitHub: [bugs](https://github.com/Sebsterio/workout-optimizer/issues?q=is%3Aopen+label%3Abug) and
[security](https://github.com/Sebsterio/workout-optimizer/issues?q=is%3Aopen+label%3Asecurity) issues. Security issues
must be fixed before any public deploy.
