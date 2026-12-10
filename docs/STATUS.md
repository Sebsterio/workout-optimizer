# Status

Last updated: 2026-12-10 (M4a run, step #160)

A snapshot of the current state, at most 30 lines: rewrite it when the state changes, don't append to it. History,
including the evidence behind each line, is in [LOG.md](LOG.md).

## Current state
- **Milestone:** M4a, spec alignment (epic #165), as a milestone run on `run/m4a`: #158 (ADR 0032) and #159 (the
  renames, Dexie version 2) are merged; #160 (the expected-fail acceptance tests) is in its PR. Then M4b (#85).
- **Stack:** TypeScript 6 npm workspaces (`client`, `server`, `shared`): Vite 8, React 19.3, React Router 8, Dexie with
  per-record sync; Express 5, a shared Zod contract, Better Auth, Mongoose 9 on MongoDB 8 ([ADRs](decisions/README.md)).
- **Spec:** [docs/spec/](spec/README.md) is the source of truth for behaviour. The entry and protocol format for M4a
  is [ADR 0032](decisions/0032-entry-model.md).

## Next step
#161, the entry model in the schema, server, sync and data layer; then a planned stop for the user's review.
Decisions from the stop after #159: #164 updates the spec's "today" notes; #161 renames `log.ts`, `log-utils.ts` and
`logChange`; the guard-edit fix for `run.mjs status` is the user's (#170). To try the app, use guest mode (ADR 0032, Storage); after the run, the user
connects a fresh dev database. Then plan M4b.

## Open follow-ups
- M4 leftovers: #125 (health-check ping timeout test); #128 (cap log-entry params) moves into M4a's #161.
- Before the public deploy (M5): #134 (per-user rate limits and quotas). M6: #135 (a device clock > 60 s fast).
- Tooling: #131, #133, #136, #137; guard-hook heuristic gaps #151. M4b: #114 (colour contrast).

## Open decisions (the user's)
- Deleting the leftover spike folder `C:/wo-spike-toolchain`.

## Known issues
Tracked on GitHub: [bugs](https://github.com/Sebsterio/workout-optimizer/issues?q=is%3Aopen+label%3Abug) and
[security](https://github.com/Sebsterio/workout-optimizer/issues?q=is%3Aopen+label%3Asecurity) issues. Security issues
must be fixed before any public deploy.
