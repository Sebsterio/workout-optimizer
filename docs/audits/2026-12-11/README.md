# Workout Optimizer engineering audit · 11 December 2026

**Proceed with M4b. Fix how the Tracker opens and saves entries before restyling it.** A cell outside the loaded date range can open as empty, and saving that draft can delete an existing workout. Several editors also discard their drafts before Dexie confirms the write. A lookup by target and absolute date at activation, followed by an awaited local commit, addresses both problems while preserving the existing component structure.

**Treat account isolation as a separate release decision.** A tab can hold one owner’s work while its requests use another owner’s session cookie. Bind sync, publication and destructive local actions to their intended owner before wider signed-in use. Guest-mode UI work can proceed alongside this work.

## Changes to schedule

| When | Action and acceptance criterion |
|---|---|
| Before Tracker restyling | Cover occupied cells outside the loaded range, failed local writes, and Duplicate or Undo after a write failure. Preserve the draft when saving fails. |
| First protocol-editor change | Apply the edited fields to the current record in the transaction. A rename must preserve a concurrent visibility change and must not revive a deleted record. |
| During M4b | Decide Duplicate behavior and metric-type history. Give the editor a typed identity, preserve keyboard focus across date windows, and implement dialog focus before mapping interaction states to CSS tokens. |
| Before wider signed-in use | Verify that a stale tab cannot upload, publish or clear data under a replacement account. |
| M5 and pre-public work | Resolve deletion ordering under concurrent writes, make local cleanup retryable, and bound sync replay metadata under #134. |
| M6 | Fix offline-start reconnect, clock correction under #135 and stale-cursor recovery on combined push/pull. Decide cross-device deletion semantics before changing cascades. |

Preserve atomic Dexie record/outbox/clock writes, the shared request contracts and feature-specific editor components. The reviewed failures have narrow fixes. A general command framework or wholesale component reorganization would increase the scope of M4b without resolving an additional finding.

## Reports

- [A1 · Architecture and engineering quality](A1-architecture.md)
- [A2 · Frontend engineering audit](A2-frontend.md)
- [A3 · Backend engineering audit](A3-backend.md)
- [A4 · Local-first architecture and data integrity](A4-local-first-integrity.md)
- [A5 · Security and privacy audit](A5-security-privacy.md)
- [A6 · Test quality and specification alignment](A6-test-quality.md)
- [Workout Optimizer · Final engineering audit synthesis](final-synthesis.md)

## Audit basis

Static inspection of [main at a16287d](https://github.com/Sebsterio/workout-optimizer/tree/a16287d6b948d128acb0043aa748a18bc35d4cb8) after the M4a close-out. The human development baseline is [legacy-2020](https://github.com/Sebsterio/workout-optimizer/tree/98af34e133586f849dc279a49114eba3b32c1e16). Source paths and line numbers refer to the audited revision. Each domain report records its original assessment. The [final synthesis](final-synthesis.md) gives the reviewed severity, qualifications, decision points and remediation order. No tests, builds or application flows were executed.
