# 0008. Evolve in place, TypeScript first

- Date: 2026-12-02
- Status: Accepted. This is a principle; the concrete choices are separate ADRs written in M3.

## Context
The current stack is Express 4, Mongoose 5, React 16 on Create React App (deprecated), Redux without Toolkit, React
Router 5 and enzyme. (Note, 2026-12-03: M1 moved to Mongoose 6, which Node 26 forced; see LOG.) The options were:
- evolve in place;
- replace aggressively, with a full-stack framework or a backend-as-a-service;
- upgrade versions only, staying on plain JavaScript.

## Decision
Evolve in place, TypeScript first.
- Keep the overall shape: an Express-style API, a React single-page app and a global store.
- Add TypeScript, plus validation schemas shared by client and server.
- Replace the tools that are dead (Create React App, enzyme).
- Replace another part (the database, the sync layer, the state library or the server framework) only when evidence
  shows it removes a whole class of bugs. The sync layer is the most likely candidate.

## Consequences
- M2 tests must treat the app as a black box, so they survive the migration: API contract tests and end-to-end tests,
  not tests of component internals.
- Types and tests give agents fast feedback on their work.
- In M3, every replacement must be justified with evidence from M2 or from a spike.

Note, 2026-12-03: M3 applied this principle in ADRs 0016–0027.
- The database and the server framework stayed: MongoDB ([0021](0021-database-mongodb.md)) and Express
  ([0023](0023-express-5-zod-contract.md)).
- The sync layer was replaced ([0020](0020-sync-per-record.md)).
- The global Redux store was replaced by Dexie (IndexedDB) as the client store ([0022](0022-state-dexie.md)), with
  the evidence given there.
