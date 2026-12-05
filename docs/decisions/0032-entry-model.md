# 0032. The entry model: lines, a planned or done level, and the protocol additions

- Date: 2026-12-05
- Status: Accepted
- Supersedes in part: [0020](0020-sync-per-record.md) (the wire format's record names and the log entry's shape),
  [0021](0021-database-mongodb.md) (the collection names and the `logEntries` row) and [0022](0022-state-dexie.md)
  (step 10's "one value per param")
- Spec: [general.md](../spec/general.md), [tracker.md](../spec/tracker.md), [protocols.md](../spec/protocols.md)

## Context
M4 stored an entry as one flat record, `{ date, fieldId, intensity, rest, params, notes }`. It held one value per
param, Done was a program param, and intensity 0 stood in for "no level". The spec (PR #156) wants an entry made of
lines, each a log or a plan, and a level that is planned, done or absent. The disparity report on #165 traces the
flattening to ADR 0021's data model, ADR 0020's wire-format addendum and ADR 0022's step-10 addendum. None of them
asked whether rows were intended.

There is no production data before M5 ([0013](0013-start-fresh-data.md)), so the format can change now without a
migration. The protocol fields that M6 will show (sources and the republish permission) are stored now for the same
reason: after M5, each format change needs a migration.

## Decision

### Names
#159 applies the renames in [general.md](../spec/general.md#concepts) to the wire format and the stored names:

| Today | After #159 |
|---|---|
| change types `program`, `logEntry` | `protocol`, `entry` |
| `ProgramData`, `PublicProgram`, `ProgramId`, `LogEntryData`, `LogEntryId`, `FieldId` | `ProtocolData`, `PublicProtocol`, `ProtocolId`, `EntryData`, `EntryId`, `TargetId` |
| a program's `fields`; an entry's `fieldId` | `targets`; `targetId` |
| a field's `params` | `metrics` |
| `rest`, on a level and on today's entry | `recovery` |
| the settings' `currentProgramId` | `currentProtocolId` |
| collections `programs`, `logEntries`, `publicPrograms` | `protocols`, `entries`, `publicProtocols` |
| Dexie tables `programs`, `logEntries`; `meta.mode` `"local"` | `protocols`, `entries`; `"guest"` |

Unchanged: `settings`, `syncCounters`, `outbox`, `meta`, `levels`, `intensity`, and the starter's fixed ids (`standard`
and `standard-<name>`). The entry's `params` isn't renamed: #161 replaces it with `details` and `level`.

### The entry
`EntryData`, in `shared/src/sync.ts`:

```ts
EntryData = {
  date: LocalDate;           // YYYY-MM-DD, the user's local calendar date
  targetId: TargetId;
  details: Line[];           // at most 20, in display order (M-4)
  level: EntryLevel | null;  // null is "no level" (M-14)
  notes?: string;            // 1 to 1000 characters, not only whitespace (M-3)
};
Line = {
  values: Record<MetricId, number | boolean>; // at most 8 keys; numbers are whole, 0 to 999 (M-4, P-27)
  done: boolean;             // true: a log; false: a plan (M-4)
};
EntryLevel = {
  levelId?: LevelId;         // the target's level it was set from; absent for a custom level (M-15, M-21)
  intensity: number;         // 0 to 10, copied when the level is set (M-21)
  recovery: number;          // 0 to 14 days, copied when the level is set (M-21)
  done: boolean;             // false: planned; true: done (M-11)
};
```

- **One entry per target and day,** with the id `<date>:<targetId>`, as before. The server checks that the id matches
  `data`.
- **Lines have no ids** (user, 2026-12-05). They're edited only inside their entry, and sync merges whole entries, so
  an id would identify nothing. The modal keys its rows with ids kept only in React state. A new line goes at the end
  (M-6).
- **Values are keyed by metric id.** A line can lack a value for a metric: one added to the target after the line was
  written, or a number box the user emptied. The modal then shows an empty box (or an unticked checkbox), Save stores a
  value only for an input the user changed, and the cell shows `?` in its place, as in `3-?-20` (T-8; user,
  2026-12-05). A line keeps the values of metrics removed later, stored but not shown (M-21). The cap of 8 is a
  target's 4 metrics (P-27) plus room for 4 removed ones; when a save would pass it, the modal drops values of removed
  metrics until it fits. This closes #128, which proposed a cap of 4 before M-21 kept removed values.
- **The level is a snapshot** (M-21). Tapping a level (M-12) writes the level's id and its current intensity and
  recovery; saving Custom (M-15) writes the two numbers and no id. Other writes keep the snapshot as stored: Duplicate
  copies it, and D-4 changes only its `done`. So editing or deleting a level in the protocol changes no entry, and the
  tracker draws cells and tails from the snapshot alone (T-6, T-7, T-9), never from the protocol.
  - The modal marks the selected level by `levelId` (M-11), so two levels with equal intensities can't both look
    selected.
  - When the target has no level with that id (deleted later, or missing from this protocol's copy of the target), the
    modal shows the level as Custom, prefilled with its snapshot. Saving without changes keeps it as stored, `levelId`
    included, because the same target in another protocol may still have that level (user, 2026-12-05).
- **No level is `null`,** never intensity 0: intensity 0 is a valid level (P-28).
- **Details and level are independent** ([general.md](../spec/general.md#two-independent-systems)). The lines' `done`
  and `level.done` are separate fields, and no write derives one from the other: ticking a line leaves the level alone,
  and setting, changing or clearing the level leaves the lines alone (also Q-5).
- **An empty entry is never stored** (M-22): no lines, `level: null` and no notes. The data layer turns a write of an
  empty entry into a tombstone when a live record exists, and into no write otherwise. This covers Save (M-20), Clear
  level (M-14) and removing the last line. Notes of only whitespace count as none.
- **Delete and Undo** (M-17): Delete writes a tombstone, and Undo writes the entry again with a new stamp, which wins
  like any later write.
- **Entries outlive targets.** An entry needs no protocol that holds its target (an archived target, P-21), so nothing
  checks that its target exists.

### The protocol
```ts
ProtocolData = {
  name: string;              // 1 to 100 characters, trimmed (P-15)
  description: string;       // up to 2000
  targets: Target[];         // at most 30, hidden ones included (P-19); ids unique
  sources: Source[];         // at most 20 (P-14)
};
Target = {
  id: TargetId; name: string; description?: string; icon: string; // as today (P-25, P-26)
  hidden?: boolean;          // true: hidden (P-22); absent or false: shown
  levels: Level[];           // at most 6 (P-28); ids unique
  metrics: Metric[];         // at most 4 (P-27); ids unique
};                           // at least one level or one metric (P-29)
Level = { id: LevelId; label: string; intensity: number; recovery: number }; // 1–30 characters, 0–10, 0–14 (P-28)
Metric = { id: MetricId; label: string } &   // label 1–30 characters (P-27)
  ({ type: "number"; default: number }       // whole, 0 to 999
   | { type: "checkbox"; default: boolean });
Source = {
  id: Uuid;                  // the published copy it was imported from
  name: string;              // that copy's name, 1 to 100 characters
  author: string;            // its author's display name, 1 to 100 characters
  allowRepublish: boolean;   // the publisher's choice (P-32)
};
PublicProtocol = ProtocolData, with no `hidden` on its targets, plus { id, author, publishedAt, allowRepublish };
```

`LevelId` and `MetricId` are today's `LocalId` (`[A-Za-z0-9_-]{1,36}`), local to their target.

- **Metric defaults** are required and match the metric's type (P-27). No metric is reserved: Done belongs to the
  line.
- **A target needs a level or a metric** (P-29), in the schema. A blank target from Add target (P-17) exists only in
  the editor's state until Save.
- **Hidden targets** stay in `targets`, in place, with `hidden: true`. Show clears the flag and moves the target to the
  end (P-20). They count toward the 30 (P-19), and Duplicate keeps the flag (P-22).
- **Sources** (P-14). Saving a library copy (P-13) sets the new protocol's sources to the copy's own, plus the copy
  itself at the end. Duplicate (P-5) copies them, and nothing else writes them. Past 20, an import drops the oldest
  source after the first, so the original and the 19 newest stay (user, 2026-12-05).
- **The republish permission lives on each source,** not on the protocol. Publishing stores the publisher's choice as
  the copy's `allowRepublish`. Saving the copy copies it into the new source, and a duplicate inherits it with the
  sources. A protocol can be published only if none of its sources has `allowRepublish: false` (P-32). So imports and
  their duplicates inherit the permission with no field of their own, along any chain of imports. A flag on the
  protocol would repeat what the sources already say, and could disagree with them.
- **Publishing** (P-31, P-32): `POST /api/library` takes `{ protocol: ProtocolData, allowRepublish: boolean }`. The
  server publishes only the visible targets (without `hidden`), the sources as sent, and the account's name as the
  author. The request schema refuses (400) a protocol with a source that disallows republishing. Until M6 adds the
  checkbox, the client sends `allowRepublish: true`, its default.

### What the schema enforces, and what only the UI does
The shared Zod schemas check every record on the server and in the client's writes, so the schema rules hold on every
device and on the server.

| Rule | Enforced by | Why |
|---|---|---|
| Shapes, strict objects, ranges and caps: M-3, M-4, M-15, P-14's cap, P-19, P-27, P-28 | schema | a property of the record alone |
| A live entry isn't empty (M-22) | schema; the data layer writes a tombstone or nothing | the same |
| No level is `null` (M-14) | schema | the same |
| A target has a level or a metric (P-29) | schema | the same |
| Target ids are unique in a protocol, level and metric ids in a target *(derived)* | schema | entries and lines refer to them by id (M-21) |
| An entry's id matches its date and target | server | as today |
| Hidden targets aren't published (P-31) | server, at publish | |
| No publishing when a source disallows it (P-32) | the publish request's schema; the UI disables Publish (M6) | |
| The day rules: Add log and Add plan by day (M-6), no Done in the future (M-8), the level's state by day (M-12, M-15), the switch on today only (M-13), a copy to the future plans everything (D-4) | UI only | "today" is the device's local date (below) |
| Values and `levelId` match the target's metrics and levels, and each value's type matches its metric | UI only | an entry names no protocol; a target can sit in several protocols with different metrics and levels; removed metrics keep their values (M-21) |
| Labels and names are unique (P-25, P-27, P-28) | the editor | as today |
| Sources can't be edited (P-14) | the UI | |

The day rules can't be server rules. "Today" is the user's local calendar date on the device that writes. The server
knows neither the user's time zone nor which device's clock is right, and an entry that was valid where it was written
(a log made while travelling, or on a device whose date runs ahead) must still sync. So the records accept any
combination of date and `done`, and the UI keeps the rules.

P-32 is a courtesy the app keeps, not a security boundary: a modified client can drop the sources before publishing.

### Sync invariants (ADR 0020, unchanged)
- An entry, a protocol and the settings are each one record, and the last write wins per whole record, by HLC stamp.
  Two devices that edit one cell offline keep only the later entry, its lines included, as with today's flat record.
  Merging line by line would need line ids, which this ADR decides against.
- A delete is a tombstone with no data, and a later write revives the record (Undo, M-17).
- Every record object is strict: the server and the client's write checks refuse unknown keys.
- The clamp, the cursor, paging and batching don't change. The largest entry is about 11 kB (20 lines of 8 values,
  and 1000 characters of notes in a 3-byte script). Sources add at most about 14 kB to the largest protocol, which
  then reaches about 230 kB in a 3-byte script, under the 256 kB body limit; #161 checks it with a test. The
  body-limit tests that built a 200 kB entry from thousands of params need another way, as #128 says.

### Storage: no migration
There's no production data before M5, so nothing is migrated. The format changes twice in M4a: the names in #159,
then the shapes in #161.
- **Dexie.** Each of those PRs bumps the database version once (to 2, then 3). The upgrade deletes the renamed tables
  (`programs: null`, `logEntries: null`) and empties the other tables, `meta` included, except `meta`'s `node` and
  `clock`, so this device's stamps keep increasing. The device then starts as a fresh install (P-8).
- **Server.** The record models keep their envelope: `data` is Mixed and validated by the shared schemas
  ([0021](0021-database-mongodb.md) addendum). #159 renames the collections and the library model's `fields`, and
  #161 adds `sources` and `allowRepublish` to the library model.
- **Dev database.** It's replaced, not migrated. At the planned stops after #159 and after #161, the user drops the
  app's collections in the dev database: `programs`, `logEntries` and `publicPrograms` (after #161: `protocols`,
  `entries` and `publicProtocols`), `settings` and `syncCounters`. Better Auth's collections can stay: a device whose
  cursor is past the new counter starts again from 0 (ADR 0020's addendum). The tests use in-memory databases.

### Which PR builds what
- #159: the names above, Dexie version 2 and the collection names, with no change in behaviour.
- #161: the shapes and the schema rules above, the server (publishing, hidden targets, P-32), sync, Dexie version 3,
  and the data layer's rules (empty entries, the level snapshot, sources on import and on duplicate).
- #162: the Entry modal, the cell text and Duplicate, with the UI rules above (the day rules, missing values, a level
  the target no longer has).
- #163: the protocol editor: Add target, hidden targets and the delete dialogs.
- M6: showing the sources, the republish checkbox, and Publish disabled with its reason.

## Consequences
- ADRs 0020, 0021 and 0022 carry a note at each superseded part. The rest of them stands: per-record last write wins,
  tombstones, the outbox, the clamp and the cursor.
- Statistics (S-*) read details and levels as separate sets.
- From M5 on, any change to these shapes needs a migration.
- #164 corrects PRODUCT.md's description of the old log entry.
- A snapshot keeps its `levelId` even when the current protocol no longer has that level, so switching to a protocol
  that still has it shows it selected again.
