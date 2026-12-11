# A5 · Security and privacy audit

**The highest-priority finding is cross-account publication.** A stale editor can hold one account’s private protocol while the browser cookie identifies a different account. The server uses the cookie to authorize and attribute the publication, then exposes the submitted protocol in the public library. Fix publishing alongside A4’s sync ownership issue, before wider signed-in demos or public use.

This review covered tracked source, ADRs and test assertions at `main` commit `a16287d6b948d128acb0043aa748a18bc35d4cb8`, with targeted comparison to `legacy-2020`. No tests, requests, database operations or inspection of secrets or personal data took place.

## Security posture

M4 materially improved the legacy `x-auth-token` flow. The application uses MongoDB-backed cookie sessions, centralizes authorization on private API routes, checks the configured origin on unsafe contract methods, and requires a password for account deletion. Better Auth uses an exact route and method allowlist. Cookies are `HttpOnly`, `SameSite=Lax` and configured as `Secure` under HTTPS. The source tests assert cookie tampering, session revocation and cross-origin refusal. The registration response for a duplicate email is a documented product exception. Preserve these controls during the ownership fixes. Evidence: `server/auth.ts:85–136`, `server/route.ts:62–81`, `server/app.ts:102–128`, `test/api/auth.test.js:408`, `docs/decisions/0024-auth-better-auth.md:40–55,103–116`.

## Findings

### A5-01 · Publishing and logout can act under a different account from the one the tab expects

**High severity for publication, medium for logout · High confidence · Medium complexity jointly with A4 · Before wider signed-in demos**

The editor enables Publish using the tab’s cached user and submits the protocol the tab holds. The request conveys no expected account. If the browser session has changed, the server can publish that protocol under the replacement account’s name. Logout has a related gap. It can end the current cookie’s session and clear all Dexie tables, including local records belonging to the replacement account. This is a new finding in the post-tag account lifecycle and publication path. It shares a root cause with A4-01, with a different consequence on the P-31 public surface. Evidence: `client/src/containers/protocol-menu/protocol-menu.container.tsx:17–45`, `shared/src/endpoints.ts:35–49`, `server/routes/library.ts:10–39`, `client/src/contexts/auth.tsx:166–189`, `client/src/data/local-data.ts:8–19`.

Compare the expected owner with the authenticated identity before publishing or acting on an account session. Keep server authority tied to the cookie. Separately, invalidate stale editor state and verify local ownership inside the transaction that clears data. A request identity check alone cannot establish which account supplied an already-open draft. Include publishing and logout in the shared-browser regression for A4.

### A5-02 · Sync accumulates replay metadata without a per-record bound

**Medium severity · High confidence · Medium complexity · Before public deployment**

The server retains the highest clamped stamp per client-supplied HLC node in each affected record. The contract validates node syntax. The stored map has no size bound, entries can accumulate even when a submitted change loses, and later pushes read the entire map for that record. Sustained growth can eventually make the record difficult to update or exceed the database’s document limit. This is residual debt from the post-tag fix for clamped retries. Evidence: `shared/src/sync.ts:12–19,285–306`, `server/models/record-fields.ts:11–12`, `server/sync/sync.ts:76–83,115–149`, `test/api/sync.test.js:1095`.

Add a cumulative bound to the design while preserving the regression guarantee that an old retry cannot displace a newer edit. Include a transition for existing records. Treat this as an acceptance criterion alongside #134. Request and rate limits constrain traffic, while the accumulated per-record state needs its own bound. #135 covers fast-clock convergence. [#134](https://github.com/Sebsterio/workout-optimizer/issues/134) · [#135](https://github.com/Sebsterio/workout-optimizer/issues/135)

### A5-03 · Account deletion leaves other devices’ local copies and can leave the requesting copy after a wipe failure

**Medium severity · High confidence in the control flow · Small complexity for disclosure and retry, medium for cross-device handling · Decide before launch**

Deletion clears the browser that requested it. Another browser sees the missing session as expiry, retains its Dexie records and outbox, and can continue opening Tracker through persisted account mode. This is consistent with ADR 0022’s deliberate retention on ordinary expiry, while the product promises deletion of all the user’s data. A local wipe can also fail after the server has succeeded and the client has already cleared its user state. The signed-out Account screen has no logout action, and Options’ Clear cache operates on `localStorage`. This is a new product and recovery gap in the post-tag deletion flow. A4-04 covers the separate server race. Evidence: `docs/PRODUCT.md:35`, `docs/decisions/0022-state-dexie.md:84–92`, `client/src/contexts/auth.tsx:95–103,118–124,177–198`, `client/src/containers/guards/require-start.tsx:13–17`, `client/src/containers/account/account.page.tsx:34–46`, `client/src/containers/options/options.page.tsx:5–21`.

Explain which devices are cleared and make local removal retryable while signed out. Decide how a previously connected device should distinguish deletion from ordinary expiry when it next reconnects. A device that remains offline cannot receive such a distinction.

### A5-04 · A deleted account’s display name can survive in downstream public attribution

**Medium privacy impact · High confidence · Small complexity for disclosure, medium for consistent redaction · Decide before public publishing**

Account cleanup deletes publications by `authorId`. P-14 imports copy source IDs, protocol names and display names into a separate attribution chain. Republishing stores and returns those snapshots. A display name can therefore remain in another user’s publication after the original account and its publications are deleted. This follows from the post-tag M4a attribution model and is visible in the API ahead of M6’s source display. P-14 requires attribution, and the earlier #122 decision addresses direct publications. Extend the decision to downstream snapshots. Evidence: `server/auth.ts:70–77`, `client/src/data/protocols.ts:115–145`, `server/routes/library.ts:10–21,25–39`, `docs/spec/protocols.md:52–61`, `docs/LOG.md:565`.

Decide whether public attribution endures, with disclosure at publication and deletion, or whether names are redacted while preserving source identity and republish choices. ADR 0032 already defines P-32’s republish flag as a courtesy. M6’s planned controls belong to that decision. [ADR 0032](https://github.com/Sebsterio/workout-optimizer/blob/a16287d6b948d128acb0043aa748a18bc35d4cb8/docs/decisions/0032-entry-model.md#L169)

### A5-05 · Request and error logs accept more data than they need

**Medium severity · High confidence about the logging paths · Small complexity · Before public deployment**

The post-tag logger strips query strings, redacts common credential fields and keeps routine request bodies outside the log. It still preserves other headers, including the effective client IP stamped before logging. The 5xx path passes raw exceptions to the logger, and the hardening test expects internal exception text in the log while the client receives a generic message. Startup and post-deletion cleanup failures also pass raw exceptions. The finding is that the logger accepts these fields. Static inspection established no actual disclosure of credentials or workout content. Evidence: `server/logger.ts:6–28`, `server/app.ts:80–96`, `server/middleware/errors.ts:80–86`, `server/auth.ts:98–105`, `test/api/hardening.test.js:43–60,182–195`.

Allowlist fields needed for request diagnosis, classify unexpected errors without raw messages or properties by default, and set retention for logged IPs and the separately stored rate-limit records. Preserve the existing generic client error shape.
