# A1 · Architecture and engineering quality

## Scope and assessment

The architecture review followed normal entry points from React through Dexie and the shared contract to the Express API. It compared selected pre- and post-tag implementations and read the functional specs, ADRs and relevant tests as text.

The three workspaces have useful responsibilities. Shared schemas define record shape, the data layer owns validated local transactions, and the server owns authentication and cloud persistence. **The main weakness is above the transaction boundary.** UI code takes a rendered snapshot, constructs a whole replacement record and sometimes leaves the workflow before the write commits. The transaction reliably saves the record it receives, even when that record embodies stale state or the UI has already reported success.

Keep the shared contract, Dexie transaction and outbox, stable target IDs, and entry-level snapshots. The substantial simplification is to move intent and success handling to the appropriate boundaries. A broad framework or storage rewrite would add work with little bearing on the findings.

## Findings

### A1-01 · Protocol edits can overwrite unrelated changes or revive a deleted protocol

**High severity · High confidence · Medium complexity · Before M4b**

The editor merges a partial update into the protocol from the caller’s render. Target commands similarly compute a whole target list before writing it. If one tab hides a target and another tab submits a description edit from an older render, the newer description write can also restore the old visibility flag. The write path can replace a tombstone with live data because it uses the caller’s payload without checking that the edited protocol still exists. Per-record last-write-wins then replicates the aggregate that was committed. This is a local read-modify-write problem even with networking disabled. Evidence: `client/src/containers/protocol-menu/use-modify-protocol.ts:13–19`, `protocol-menu.tsx:82–97,164–169,194–200` in the same directory, `client/src/data/protocols.ts:59–72`, `client/src/data/write.ts:65–77`.

Apply editor operations to the current record inside the existing Dexie transaction. Read by protocol and target ID, apply the intended fields or list operation, and return a clear outcome if the underlying record disappeared. Preserve the atomic P-21 cascade. This is a new finding in the post-tag Dexie and M4a editor integration. It affects P-15 and P-17–P-22 and fits within ADRs 0020 and 0032. A later regression should interleave metadata and target edits, and cover a queued edit after deletion.

### A1-02 · Editors can report success before local persistence confirms it

**High severity · High confidence · Medium complexity · Before M4b**

`useReport` catches an error for the banner and returns `void`. Entry Save closes the editor immediately. Duplicate starts picking from the submitted draft before the source write succeeds. Delete shows Undo before the delete commits, and Undo dismisses its toast before the restore commits. A failed operation can therefore discard a draft, offer an inaccurate Undo, or copy data that never persisted at the source. Target Save shares the pattern. Library Activate also saves and sets the current protocol in separate transactions while the preview closes and navigates. A failed second write can leave a saved import without the requested activation. Evidence: `client/src/contexts/alert.tsx:39–47`, `client/src/containers/entry-modal/entry-modal.container.tsx:24–35`, `entry-modal.tsx:88–98` in the same directory, `client/src/containers/modal/modal.container.tsx:11–15`, `client/src/containers/protocol-target-menu/protocol-target-menu.tsx:90–108`, `client/src/containers/protocol-preview/protocol-preview.container.tsx:25–31`, `protocol-preview.tsx:30–38` in the same directory.

Return an awaitable outcome. Keep the draft and retryable action available on failure, guard pending submissions, and transition after the local commit. Compose library import and activation in one transaction while preserving idempotent re-import. This is a new systemic finding in the post-tag #129 persistence adapter as used by M4a. D-5 and M-17 explicitly depend on the ordering. M-20 and P-12 also benefit. The control flow is visible statically. Failure recovery and duplicate submission warrant tests during remediation.

### A1-03 · Metric type changes can erase historical values on an unrelated Save

**High severity · High confidence in current behavior · Medium complexity · Decide before M4b changes the editor**

Changing a metric’s type preserves its ID. The tracker displays the raw stored value and the editor treats a value of the previous type as absent. A notes-only Save rebuilds all rows and drops that value. Another saved protocol sharing the target can still use the old type. Evidence: `client/src/containers/protocol-target-menu/protocol-target-menu.utils.ts:88–92`, `client/src/data/entry-utils.ts:57–69`, `client/src/containers/entry-modal/entry-modal.utils.ts:72–111`, `docs/decisions/0032-entry-model.md:69–77`.

This is the data-retention consequence already raised in #180. Decide whether a type change creates a new metric identity under M-21’s removed-metric lifecycle, or preserves identity and the former value. A display-only fix would leave the save behavior unresolved. This agent-written M4a interaction also affects M6 statistics under S-1. Include notes-only edits and shared target definitions in the acceptance cases. [#180](https://github.com/Sebsterio/workout-optimizer/issues/180)

### A1-04 · Duplicate bypasses the target editor’s uniqueness rule

**Medium severity · High confidence · Small complexity after a decision · M4b planning**

Duplicating a target repeatedly generates the same capped `name (copy)` with a fresh ID. The action writes directly, bypassing the editor’s unique-name check. The repeated-copy test asserts distinct IDs and leaves names unexamined. ADR 0032 assigns name uniqueness to the editor. P-18 supplies the literal default name and P-25 requires uniqueness, so the collision policy needs a product decision. Evidence: `client/src/containers/protocol-menu/protocol-menu.tsx:161–171`, `client/src/data/protocol-targets.ts:48–59`, `client/src/containers/protocol-target-menu/protocol-target-menu.utils.ts:94–126`, `client/test/unit/data/protocol-targets.test.ts:133–138`, `docs/decisions/0032-entry-model.md:154–172`.

Keep `(copy)` where available. If numbered alternatives are accepted, generate them against the live target list, including hidden targets, inside the A1-01 mutation. Check collisions after truncation. The current write path is post-tag. The audit has not established whether the original copy behavior had the same collision.

### A1-05 · Global modal state has taken ownership of Tracker workflows

**Medium severity · High confidence · Medium complexity · During M4b**

The global provider stores mode and payload independently, casts the payload at render time and owns Duplicate picking, replacement confirmation and the Undo toast. It is mounted above routing. This permits invalid mode/payload combinations and gives Tracker-specific interactions application-wide lifetime by default. The provider inherits the legacy global modal pattern through the post-tag Redux replacement. M4a added the entry workflow state. Evidence: `client/src/contexts/modal.tsx:7–27,52–118`, `client/src/containers/modal/modal.tsx:74–107`, `client/src/containers/app/app.tsx:17–22`, `client/src/index.tsx:21–27`.

Keep a shared dialog shell with typed payload variants. Give Tracker ownership of its picking flow and explicitly define what happens on navigation and ownership changes. Reuse this work for focus and Escape behavior. The type and route-lifetime gaps are already tracked. A2 will report the concrete interaction paths, and A4 covers persistence ownership. [#133](https://github.com/Sebsterio/workout-optimizer/issues/133) · [#176](https://github.com/Sebsterio/workout-optimizer/issues/176) · [#178](https://github.com/Sebsterio/workout-optimizer/issues/178) · [#180](https://github.com/Sebsterio/workout-optimizer/issues/180)

### A1-06 · Data writes and resets depend directly on the app-wide sync singleton

**Medium severity · High confidence · Medium complexity · With account lifecycle and M6 sync work**

The write helper schedules sync after committing, and the datastore reset pauses and resumes the same service. That service imports the default database, metadata helpers, API access and React hooks. Even an operation given an explicit database still calls default app sync control. This makes transaction ownership, session transitions and status subscription harder to reason about and isolate. Evidence: `client/src/data/write.ts:18,134–142`, `client/src/data/local-data.ts:1–19`, `client/src/sync/sync-service.ts:8–21,37–56,112–139`, `client/src/containers/app/app.container.tsx:11–19`.

While fixing the A4 account transitions, let the application coordinate sync lifecycle and keep post-commit notification scoped to the datastore. Extract only the boundary needed by the real call sites. This is post-tag #129 coupling and fits ADRs 0020 and 0022. It carries lower implementation priority than the data integrity findings.

## Patterns to preserve and simplify

- **Preserve stable IDs and historical snapshots.** Duplication and import preserve target identity where history is shared. Duplicating a target creates a fresh identity. Recovery uses the entry’s stored level, so editing level settings does not rewrite a past workout. Re-import preserves a locally edited copy. Evidence: `client/src/data/entry-utils.ts:26–51`, `client/src/data/protocols.ts:99–146`, `client/src/data/protocol-targets.ts:48–59`, ADR 0032.
- **Preserve the useful legacy UI composition.** `Menu` provides header, content and footer slots, and the migration added a named, focusable content region where requested. The inherited picker is harder to justify as a template for new primitives. Its wrapper already has typed items, then turns them into children so the picker can clone them to inject state. Use a single controlled picker when touching that component in M4b. Evidence: `client/src/components/menu/menu.tsx:14–35`, `client/src/components/picker/picker.tsx:46–62`, `client/src/components/color-picker/color-picker.tsx:4–16`. Identical legacy barrel files were mechanically renamed and carry no evidence of new architecture.
- **Keep the target editor’s immutable updates and narrow its stringly typed API.** The legacy helper copied the array and mutated the selected item. The current helper copies both but still takes an arbitrary property name and casts the result back to its input type. Typed field handlers remove that escape hatch where M4b touches these controls. Consolidate the duplicate M-22 predicate and retire the unused recovery accessors in the same feature work. Evidence: `legacy-2020:client/src/containers/program-field-menu/program-field-menu.utils.js:32–35`, `client/src/containers/protocol-target-menu/protocol-target-menu.utils.ts:59–71`, `client/src/data/entries.ts:10–12,70–91`, `client/src/containers/entry-modal/entry-modal.utils.ts:51–53`. [#180](https://github.com/Sebsterio/workout-optimizer/issues/180)

The A1 timing assumes M4b will revisit these editor surfaces. The concurrency paths are statically supported. Their frequency, browser failure behavior and interaction quality remain unmeasured.
