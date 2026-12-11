# End-to-end tests (Playwright)

- `npm run client-build`, then `npm run test:e2e` (Playwright, Chromium; on the first run, `npx playwright install
  --only-shell chromium`). The tests run against the production build, on their own server on :5055 with an
  in-memory MongoDB. No `.env` is needed.
- Selectors live only in the page objects in `test/e2e/pages/`; specs call those, never raw selectors.
- Wait for a sync with `ApiLog.waitForPush()` (`pages/network.js`), not "the next sync": the push may already have
  happened, or may never come.
- An expected-fail test uses `test.fail()` with an `issue` annotation that links its GitHub issue.
- Never run `test:e2e:ui` or `test:e2e:debug`: they are the user's, and they block.
