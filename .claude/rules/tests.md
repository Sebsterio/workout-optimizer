---
paths:
  - "test/**"
  - "client/test/**"
  - "shared/test/**"
---

# Tests and the spec

- A test checks a requirement of [docs/spec/](../../docs/spec/README.md), and its title starts with the requirement's
  ID: `it("M-6: …")`. While the behaviour is missing or wrong, the test is `it.fails("#<n>: M-6: …")` (e2e:
  `test.fail()` with an `issue` annotation), linking the issue that will fix it.
- Never assert behaviour that the spec contradicts, even when the code does it today.
- If the spec is silent on what a test should assert, ask the user. Don't infer intent from the code.

## Running them

- Vitest, no `.env`: `npm test` (projects api, shared, unit, data, component), `npm run test:api`,
  `npm run client-test` (unit, data), all via `scripts/vitest.mjs` (a Windows drive-letter fix).
- End-to-end: `npm run client-build`, then `npm run test:e2e` (see [test/e2e/CLAUDE.md](../../test/e2e/CLAUDE.md)).
