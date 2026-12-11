---
paths:
  - "test/**"
  - "client/test/**"
  - "shared/test/**"
---

# Tests and the spec

- A test's title starts with its authority: the [docs/spec/](../../docs/spec/README.md) requirement ID it checks
  (`it("M-6: …")`), or else the issue or ADR, for areas outside the spec (such as accounts) and for provisional
  choices (`it("#<n>: …")`, `it("ADR 0024: …")`). While the behaviour is missing or wrong, the test is
  `it.fails("#<fix>: M-6: …")` (e2e: `test.fail()` with an `issue` annotation), where `#<fix>` is the issue that will
  fix it; outside the spec, `it.fails("#<fix>: #<n>: …")`.
- Never assert behaviour that the spec contradicts, even when the code does it today.
- If the spec is silent on what a test should assert, don't infer intent from the code: make a provisional choice as
  CLAUDE.md says, and title the test with the issue that flags it.

## Running them

- Vitest, no `.env`: `npm test` (projects api, shared, unit, data, component), `npm run test:api`,
  `npm run client-test` (unit, data), all via `scripts/vitest.mjs` (a Windows drive-letter fix).
- End-to-end: `npm run client-build`, then `npm run test:e2e` (see [test/e2e/CLAUDE.md](../../test/e2e/CLAUDE.md)).
