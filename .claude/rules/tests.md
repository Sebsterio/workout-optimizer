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
