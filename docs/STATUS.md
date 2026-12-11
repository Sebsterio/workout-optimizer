# Status

Last updated: 2026-12-11 (M4a close-out)

A snapshot of the current state, at most 30 lines: rewrite it when the state changes, don't append to it. History,
including the evidence behind each line, is in [LOG.md](LOG.md).

## Current state
- **Milestone:** M4a, spec alignment (epic #165), is closed: `run/m4a` merged as #182 (whole-branch review fixed in
  #181). M4b, UI and design tokens (epic #85), is next and not yet planned.
- **Stack:** TypeScript 6 npm workspaces (`client`, `server`, `shared`): Vite 8, React 19.3, React Router 8, Dexie with
  per-record sync; Express 5, a shared Zod contract, Better Auth, Mongoose 9 on MongoDB 8 ([ADRs](decisions/README.md)).
- **Spec:** [docs/spec/](spec/README.md) is the source of truth; the entry format is [ADR 0032](decisions/0032-entry-model.md).

## Next step
Plan M4b with the user (scope in [ROADMAP.md](ROADMAP.md#m4b-ui-and-design-tokens-outline); it restyles the M4a
components and needs tokens for the planned and done states). Before it, the user's answers to the spec questions: #176
(Entry modal), #178 (protocol editor), #180 (whole-branch review) and P-31 (publishing a protocol whose targets are all
hidden; today's behaviour kept, see #161). To try the app, use guest mode; the user connects a fresh dev database.

## Open follow-ups
- #125 (health-check ping timeout test). M5: #134 (per-user rate limits). M6: #135 (a device clock > 60 s fast).
- Tooling: #131, #133, #136, #137, #151. M4b: #114 (colour contrast). Later: #157 (quick level), #168 (archived targets).

## Open decisions (the user's)
- The `/doctor prompt-audit` finding from the M4a close-out (to be addressed).

## Known issues
Tracked on GitHub: [bugs](https://github.com/Sebsterio/workout-optimizer/issues?q=is%3Aopen+label%3Abug) and
[security](https://github.com/Sebsterio/workout-optimizer/issues?q=is%3Aopen+label%3Asecurity) issues. Security issues
must be fixed before any public deploy.
