# Status

Last updated: 2026-12-05 (spec alignment session)

A snapshot of the current state, at most 30 lines: rewrite it when the state changes, don't append to it. History,
including the evidence behind each line, is in [LOG.md](LOG.md).

## Current state
- **Milestone:** M4a, spec alignment (epic #165), planned; then M4b (#85). M4 closed 2026-12-04; `main` is green.
- **Stack:** TypeScript 6 npm workspaces (`client`, `server`, `shared`): Vite 8, React 19.3, React Router 8, Dexie with
  per-record sync; Express 5, a shared Zod contract, Better Auth, Mongoose 9 on MongoDB 8 ([ADRs](decisions/README.md)).
- **Spec:** [docs/spec/](spec/README.md) is the source of truth for behaviour (PR #156, awaiting the user's review).

## Next step
After the user merges #156 and the agent-rules PR: M4a, starting with #158 (ADR 0032, the entry model), in an attended
session. M4a fixes the M4 regression that flattened an entry's lines, and applies the renames. Then plan M4b.

## Open follow-ups
- M4 leftovers: #125 (health-check ping timeout test); #128 (cap log-entry params) moves into M4a's #161, which also
  confirms the decided 0–99 metric values (P-27): they cap kg at 99.
- Before the public deploy (M5): #134 (per-user rate limits and quotas). M6: #135 (a device clock > 60 s fast).
- Tooling: #131, #133, #136, #137; guard-hook heuristic gaps #151. M4b: #114 (colour contrast).

## Open decisions (the user's)
- Deleting the leftover spike folder `C:/wo-spike-toolchain`.

## Known issues
Tracked on GitHub: [bugs](https://github.com/Sebsterio/workout-optimizer/issues?q=is%3Aopen+label%3Abug) and
[security](https://github.com/Sebsterio/workout-optimizer/issues?q=is%3Aopen+label%3Asecurity) issues. Security issues
must be fixed before any public deploy.
