# A3 · Backend engineering audit

**The main backend finding belongs in M6 sync correctness.** A combined push and pull can skip restored records because the server advances the revision counter before checking whether the client’s cursor is ahead of it. The other backend findings concern contract precision and model maintenance and can be handled alongside related changes.

## Scope and assessment

This was a static review of `main` at `a16287d6b948d128acb0043aa748a18bc35d4cb8`. It covered Express route registration, shared Zod contracts, error handling, Mongoose models, sync and library routes, and relevant API tests. For two contract questions, the reviewer inspected the matching installed dependency source as text. No tests, builds, application code or database operations ran.

The shared route wrapper gives the API a consistent place for origin checks, session resolution, input parsing and response shaping. Per-record sync is a material improvement over the legacy whole-log timestamp comparison, with per-user revision ordering, transactional pushes and snapshot pulls. The model layer is small. Its main maintainability weakness is that casts hide the boundary between MongoDB’s generic stored data and the typed wire records. Evidence: `legacy-2020:server/routes/api/log.js:26–36`, `server/route.ts:57–95`, `server/sync/sync.ts:90–103,162–174`.

## Findings

### A3-01 · A push can mask a cursor that should reset after a restore

**Medium severity · High confidence · Small complexity · M6 sync correctness**

ADR 0020 calls for a pull from zero when the cursor is ahead of the account’s revision counter. A request with pending changes reserves revisions first, including for changes the server ignores. The pull checks the cursor against that increased counter. If the restored counter is 10, the client sends cursor 12 and the push reserves two revisions, the pull sees 12 as valid and omits records at revisions 12 and below. An offline client returning with queued edits can therefore miss restored records and the echo of a write from that request. The existing reset test sends an empty push. This is a new finding in the post-tag M4 sync design. Evidence: `docs/decisions/0020-sync-per-record.md:133–143`, `server/sync/sync.ts:59–73,93–103,165–174`, `test/api/sync.test.js:551–580`.

Use the counter observed before the request’s revision reservation to decide whether to restart the pull. Add a regression with a nonempty push that moves the counter past the incoming cursor. That addresses masking within a single request. If the product requires detecting a restore after other requests have already advanced the counter, a cursor will also need to identify the server history it refers to.

### A3-02 · The pulled-change schema accepts extra fields

**Low severity · High confidence · Small complexity · Next sync contract change**

`PulledChange` intersects the strict `Change` union with a `z.object` containing `rev`. In the installed Zod 4.6.7 implementation, the intersection reports a top-level unknown key only when both sides reject it. This accepts the intended revision field and also accepts stray fields, including `data` on a pulled tombstone. The server’s explicit response projection controls the fields it currently sends, so the demonstrated impact is weaker contract validation. This is new in the post-tag sync contract. Evidence: `shared/src/sync.ts:238–266,310–316`, `server/sync/sync.ts:188–200`, `package-lock.json:9039–9042`, `node_modules/zod/v4/core/schemas.js:1461–1473,1526–1569`.

Make the revision operand strict and check that valid live and deleted variants still pass while unrelated fields are rejected. Keep this with ADR 0023’s contract work.

### A3-03 · Entry tombstones accept keys that cannot identify a live entry

**Low severity · High confidence · Small complexity with a compatibility check · M6 sync correctness**

The entry key regex checks the shape of the date and target. It permits impossible calendar dates and target strings outside `TargetId`. Live changes must match their validated entry payload, while tombstones can be stored and replayed using only the broader key check. This is a new invariant gap in the post-tag entry model under ADR 0032. Evidence: `shared/src/sync.ts:28–31,180–181,204–210,232–256`, `server/sync/sync.ts:37–49,145–151,188–200`.

Derive the key from the existing date and target rules and retain the live payload equality check. Review compatibility before tightening response validation. Previously accepted tombstones need an explicit handling policy so a stricter schema does not block a pull page.

### A3-04 · Contract routes conflate an unsupported media type with a missing body

**Low severity · High confidence · Small complexity · Next API boundary change**

The JSON parser skips bodies it does not handle. The wrapper then sees `undefined`, substitutes an empty object for a route with a body schema, or treats the request as bodyless. A write with the wrong media type can therefore receive missing-field diagnostics. A bodyless route can accept a request carrying an unparsed body despite ADR 0023’s body rule. Better Auth already has a separate media-type check. The gap is in the post-tag shared route pipeline. Evidence: `docs/decisions/0023-express-5-zod-contract.md:81–103`, `server/app.ts:105–134`, `server/route.ts:62–78,122–126`, `server/middleware/errors.ts:56–69`, `test/api/contract.test.js:96–106`.

Apply the existing `415 unsupported_media_type` convention to contract requests that carry a body the parser cannot handle. Preserve the documented empty JSON behavior and define which error takes precedence when media type, origin and session are all invalid.

### A3-05 · Casts obscure the sync persistence boundary

**Low severity · High confidence · Small–medium complexity · With the next sync model change**

The three sync models repeat their schema options and indexes. The registry double-casts the entry and settings models to the protocol model. Pull then casts the assembled result to `PulledChange` while stored `data` is still `Mixed`. The shared envelope is real, but the casts make drift easy to miss and hide where tagged wire records are assembled. This is post-tag sync infrastructure, with `Mixed` payload storage deliberately retained under ADR 0032. Evidence: `server/models/entry-record.ts:5–11`, `server/models/protocol-record.ts:5–11`, `server/models/settings-record.ts:5–11`, `server/models/record-fields.ts:3–13`, `server/sync/sync.ts:22–29,187–200`, `docs/decisions/0032-entry-model.md:205–207`.

Share the envelope and index declarations, type the registry against the common envelope, and concentrate conversion to tagged wire variants in the pull mapping. Keep Zod as the authority for record payloads.

## Roadmap and verification gaps

P-9 pagination is already scheduled for M6. When implementing More, use a stable timestamp-plus-ID cursor and cover equal publication timestamps. P-32’s current check implements the courtesy behavior described in ADR 0032, and the publisher control is already scheduled. Sync and publishing both receive the larger request-body limit. Evidence: `docs/ROADMAP.md:75–81`, `docs/spec/protocols.md:39–40,105–110`, `docs/decisions/0032-entry-model.md:149–152,169–180`, `server/routes/library.ts:8–22`, `server/app.ts:130–134`.

The source supports the cursor trace, but database restore and revision interleavings were not exercised. This review also did not inspect application data for historically accepted tombstone keys. The A4 account ownership and deletion findings remain separate from this report.
