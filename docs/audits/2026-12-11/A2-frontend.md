# A2 · Frontend engineering audit

**The Tracker needs two fixes before its M4b restyling.** An occupied cell can be treated as empty while its data is loading, which can lead to deletion or an unconfirmed replacement. Keyboard users can focus the Tracker’s scroll region, but cannot activate a cell to log a workout or pick a Duplicate destination. The existing React and Dexie architecture can support both fixes through targeted changes.

This report covers `main` at `a16287d6b948d128acb0043aa748a18bc35d4cb8`. It uses static inspection of source, specs, test cases and selected comparisons with `legacy-2020`. Severity reflects the potential impact. Confidence reflects the strength of the source trace. No tests, builds or browser interactions were run. Visual polish and contrast were outside this review.

## Current architecture

The frontend has useful divisions. Dexie and live queries own local records, TanStack Query fetches the server-owned library, and feature components own transient drafts. Pure entry rules and protocol operations give behavior tests focused seams. The Entry editor already has meaningful sections, shared inputs support native labels, and route-level recovery provides a consistent fallback.

The weaker boundary is between **what the screen can display** and **what an action can safely assume**. The Tracker turns partial query results into actionable absence. Editors retain opening values while some IDs and saved values continue to change underneath them. The global modal carries both dialog presentation and Tracker-specific workflow state. Thin container/view pairs are worth simplifying where a pair merely forwards context or duplicates a prop contract. Keep the splits that isolate query, mutation or presentation responsibilities. Evidence: `docs/decisions/0022-state-dexie.md:30–42`, `client/src/containers/entry-modal/entry-modal.utils.ts:19–53`, `client/src/components/input/input.tsx:41–46`, `client/src/containers/guards/route-error-boundary.tsx:19`.

## Findings

### A2-01 · An occupied Tracker cell can open as empty

**High severity · High confidence · Medium complexity · Before M4b Tracker work**

The Tracker renders the new date window immediately while retaining the previous entry result, initially an empty array, without recording which dates it covers. `Day` passes a missing map value to the cell, and the cell treats that value as an empty entry for both editing and Duplicate. The editor initializes its draft once. If the range then loads, the already-open draft stays empty. Saving it can tombstone a live entry. Duplicate can also skip the occupied-destination confirmation required by D-3. This is a new finding in the post-tag Dexie range-query path and its M4a integration. Evidence: `client/src/containers/tracker/tracker.page.tsx:51–64,83–90`, `client/src/containers/tracker/components/day/day.tsx:25–39`, `client/src/containers/tracker/components/entry/entry.tsx:41–44`, `client/src/containers/entry-modal/entry-modal.tsx:47–51,88–93`, `client/src/data/entries.ts:33–45`, `client/src/contexts/modal.tsx:100–105`.

Distinguish loading, confirmed empty and occupied. Resolve the specific cell from Dexie before opening or selecting a destination when range coverage is unknown. A2-05 covers the interval after that read. Add a delayed-query regression for both actions. The existing entry test fixture waits before interacting, and the occupied-destination test starts with its data available. Evidence: `client/test/component/entry-support.js:137`, `client/test/component/duplicate.test.jsx:133`.

### A2-02 · Keyboard users can scroll the Tracker but cannot log a workout

**High severity · High confidence · Medium complexity for the Tracker, small for editor controls · Before or early in M4b**

Entry cells and target headers are click-only `div`s. The scroll region has a name and a tab stop, while the entry actions have neither native keyboard activation nor an accessible association with the target and date headers. This blocks Add/Edit, Duplicate destination selection and opening a target editor from the Tracker. The target editor’s Icon tab repeats the click-only pattern. Its tabs expose active styling without selected-state semantics, and Metrics and Levels include unnamed inputs and repeated `-` controls. The click-only cell and icon picker patterns are present at the legacy pin. The post-tag focus work covers the region without resolving cell activation. Evidence: `client/src/containers/tracker/components/tracker-table/tracker-table.tsx:87–102`, `client/src/containers/tracker/components/entry/entry.tsx:60–85`, `client/src/containers/tracker/components/tracker-target/tracker-target.tsx:22–34`, `client/src/containers/protocol-target-menu/components/icon-picker.tsx:13`, `client/src/containers/protocol-target-menu/protocol-target-menu.tsx:116–129`, `client/src/containers/protocol-target-menu/components/metrics-section.tsx:54`, `client/src/containers/protocol-target-menu/components/levels-section.tsx:48`.

Give cells native activation, accessible coordinates and a bounded focus model. If the Tracker uses interactive grid semantics, implement the corresponding keyboard behavior and preserve focus by absolute date and target ID when the window shifts. Use named native icon choices and identify inputs and removal controls by row and purpose. Add a keyboard journey through entry editing and Duplicate. The existing `tracker.test.jsx:231–238` checks the scroll region, and the axe target-editor scan opens the default tab. The concrete action blockers merit acceptance criteria in #85 alongside the existing dialog and axe work. [M4b #85](https://github.com/Sebsterio/workout-optimizer/issues/85) · [#176](https://github.com/Sebsterio/workout-optimizer/issues/176) · [#178](https://github.com/Sebsterio/workout-optimizer/issues/178) · [#180](https://github.com/Sebsterio/workout-optimizer/issues/180)

### A2-03 · Cross-target Duplicate can drop every metric value

**Medium severity · High confidence · Small complexity for a same-target restriction, medium for cross-target mapping · Decide before changing pick mode**

Every cell accepts a destination. The provider passes the source entry as a template against the destination target. The editor reads and writes values using destination metric IDs. The starter protocol gives different strength targets distinct IDs for the same `sets`, `reps` and `kg` labels. Copying an arms entry to chest can therefore retain lines, Done flags, notes and the level snapshot while dropping the workout’s numbers on Save. If the destination is occupied, the confirmed replacement can overwrite its details with those empty lines. The legacy flow also allowed cross-target selection, but matching labels could carry values across. The loss is a consequence of the post-tag ID-based projection. Evidence: `client/src/containers/tracker/components/entry/entry.tsx:41–44`, `client/src/contexts/modal.tsx:62–70`, `client/src/containers/entry-modal/entry-modal.utils.ts:72–111`, `client/src/data/starter-protocol.ts:19–28`, `legacy-2020:client/src/containers/log-entry-menu/components/details-section.jsx:39–47`.

D-1 refers to the next cell, D-2 promises a copy, and the banner asks for a day. Resolve the already-tracked destination rule. If copying is same-target only, constrain eligible cells and identify the target in the banner. If cross-target copying is intentional, define field compatibility and explain any values that cannot be carried over before Save. Test two distinct targets with matching labels, incompatible metrics and an occupied destination. Current D-1–D-5 component fixtures pick within the same row. [Entry and Duplicate decisions #176](https://github.com/Sebsterio/workout-optimizer/issues/176)

### A2-04 · A target draft can outlive its save destination

**High potential impact · Medium confidence in the user-facing keyboard path · Small complexity for editor identity, medium with shared dialog behavior · Before target-editor restyling**

The generic modal switches by mode, without keying the target editor by edit session. The editor initializes its fields once from props. Save uses the current target ID and those retained fields. The route and backdrop modal are siblings, and the ordinary modal leaves background controls keyboard-reachable. If a second Edit or Add action replaces the payload in the same mode, React can reuse the mounted editor and apply target A’s draft under target B’s identity. A simpler confirmed path occurs when a live update removes the edited target. `replaceTarget` finds no match, yet Save can close. If the entire protocol disappears, the target container renders `null` inside the open shell. Evidence: `client/src/containers/app/app.tsx:15–22`, `client/src/containers/modal/modal.tsx:79–89`, `client/src/containers/protocol-target-menu/protocol-target-menu.container.tsx:21–32`, `client/src/containers/protocol-target-menu/protocol-target-menu.tsx:75–108`, `client/src/data/protocol-targets.ts:42–46`.

Bind local draft state to an explicit edit session and guard replacement or disappearance of the edited entity. Give the shared dialog shell initial focus, background isolation and focus return. The inherited modal pattern acquired live identity-dependent inputs in the post-tag implementation. A1-05 covers modal ownership and typing. A1-01 and A1-02 cover transactional target updates and success transitions. Verify the actual keyboard sequence later, along with a mounted editor whose target disappears. [Dialog work #178](https://github.com/Sebsterio/workout-optimizer/issues/178) · [Modal typing #133](https://github.com/Sebsterio/workout-optimizer/issues/133)

### A2-05 · Drafts and Undo can overwrite an entry that changed after opening

**Medium severity · High confidence · Medium complexity · Design with A2-01, cover multi-tab behavior before M6 conflict acceptance**

Save writes the opening snapshot plus local edits without an expected record stamp. If tab B changes an entry’s lines after tab A opens it, tab A can save only a note and restore the old lines. Delete can remove newer content while offering Undo of the older snapshot. Opening the cell locally dismisses its toast, while a newer write from another tab does not. This is a new UI-level finding in the post-tag snapshot and outbox design. ADR 0032 explicitly allows a deliberate Undo to take a new winning stamp. Evidence: `client/src/containers/entry-modal/entry-modal.tsx:47–53,76–93`, `client/src/containers/entry-modal/entry-modal.container.tsx:21–29`, `client/src/contexts/modal.tsx:52–60`, `client/src/containers/modal/modal.container.tsx:11–15`, `client/src/data/write.ts:101–119`, `docs/decisions/0032-entry-model.md:183–186`.

Return the observed record stamp when opening an action and compare it inside its write transaction. Keep the draft on conflict and make replacement deliberate. Decide whether Undo should restore only its own tombstone or offer an explicit override when newer content exists. Exercise a second writer both while the draft is open and between Duplicate confirmation and Save. A1-02 covers waiting for the commit. A4-02 covers changes of account ownership.

### A2-06 · An open Tracker can retain yesterday’s day rules

**Medium severity · High confidence · Small–medium complexity · With Tracker date identity in M4b**

`TrackerPage` and `Day` each read the clock during render and have no local-day change subscription. Columns use relative offset keys, and the editor keeps the supplied offset for its past, today and future decisions. An idle tab can show yesterday as today until another render. An already-open editor continues applying its opening classification. The destination date itself stays fixed. The affected behavior includes Add log/Add plan, the Done control, Planning/Logging and Duplicate’s conversion for future dates. The relative-day convention is inherited. Several affected rules were added or expanded in M4a. Evidence: `client/src/containers/tracker/tracker.page.tsx:53–56,83–90`, `client/src/containers/tracker/components/day/day.tsx:18–24`, `client/src/containers/entry-modal/entry-modal.tsx:39–55`, `client/src/containers/entry-modal/entry-modal.utils.ts:19–47`.

Use one current local-day value for both the range and the columns. Refresh it at midnight and when the page resumes. Keep edit destinations as absolute local dates and evaluate action eligibility against the current day. Verify an overnight Tracker and an overnight draft. `test/e2e/entries.spec.js:144–177` reloads the page at the new date and therefore bypasses this case.

### A2-07 · Protocol metadata can appear dirty after a normalized save or a live update

**Medium severity · High confidence · Small–medium complexity · With M4b editor save state**

The form copies the name and description once, then compares them to current live props. A name with trailing whitespace can save successfully under the shared schema’s trim rule while leaving Save and Cancel enabled. A live update can also make an untouched draft appear edited. Saving that draft resubmits old fields. This is a new finding in the current live-query integration and is distinct from A1-01’s transaction boundary. Evidence: `client/src/containers/protocol-menu/protocol-menu.tsx:64–69,92–102,146–156`, `shared/src/sync.ts:147–159`, P-15.

Use live values for untouched fields, track actual edits against their baseline and acknowledge canonical values after a committed save. Patch only edited fields. Cover a normalized save and a second writer updating an untouched form.

### A2-08 · “Clear cache” can erase a persisted theme

**Low severity today · High confidence · Small complexity · Before choosing M4b preference storage**

The inherited Options control enables itself for any `localStorage` key and clears the entire origin’s storage. Domain records now live in IndexedDB, and startup already removes the two legacy storage keys explicitly. If M4b saves themes in `localStorage`, the new preference would enable the control and fall within its deletion scope. Evidence: `client/src/containers/options/options.page.tsx:5–10`, `client/src/data/local-data.ts:37–41`, `docs/ROADMAP.md:44–55`.

Retire the control if it has no remaining cache responsibility, or scope it to an explicit set of owned cache keys. Include any retained cache action in the theme persistence acceptance case.

## M4b sequencing and verification gaps

- **Before Tracker and editor restyling**, fix actionable reads and commit-aware transitions. Establish absolute cell identity and a typed, identity-bound edit session. This addresses A2-01, A2-04 and A1-02 where their fixes meet.
- **During M4b**, make Tracker entry and Duplicate usable from the keyboard, implement dialog focus behavior, and fix draft reconciliation and date rollover where the relevant surfaces are already changing. Keep the cross-target copy decision in #176 and add a concrete keyboard acceptance journey to #85.
- **Before M6 conflict acceptance**, validate the expected-stamp policy for stale drafts and Undo alongside multi-tab tests. The audit established the write paths from source. It did not measure the timing window, verify a screen-reader journey, or exercise an actual concurrent write.
