# 0033. Each protocol owns its targets

- Date: 2026-12-12
- Status: Accepted
- Supersedes in part: [0021](0021-database-mongodb.md) (ids kept when a program is copied or downloaded, so the same
  exercise keeps one history across programs) and [0032](0032-entry-model.md) (the rules that existed because another
  protocol could hold the same target)

## Context
Until now, protocols could share a target: Duplicate (P-5) and import (P-13) kept the target ids, and an entry is keyed
by `<date>:<targetId>` with no protocol field. Two protocols holding one target id showed the same entries and would
feed the same statistics. Deleting data had to check every saved protocol first, so "Delete protocol and data" (P-6)
and a target's Delete (P-21) kept the entries of a target that another saved protocol still held.

The user decided on 2026-12-12 that each protocol's targets are separate, even when they are identical. Links between
targets in different protocols (tags or categories, for statistics) come after v1, as their own feature (P-34).

## Decision
- **A target id belongs to one protocol.** Every write that creates a protocol from another gives each target a new
  random id: Duplicate (P-5) and importing from the library (P-13). Level and metric ids stay, since they are local to
  their target. Duplicating a target within a protocol already did this (P-18).
- **The import keeps the published copy's protocol id,** so saving the same library protocol again still adds
  nothing. Only the target ids are new.
- **Deleting data no longer checks other protocols.** "Delete protocol and data" and a target's Delete tombstone every
  entry of the targets involved.
- **The entry format doesn't change.** Entries stay keyed by `<date>:<targetId>`; unique target ids are enough to keep
  protocols apart, so no protocol field is added and the sync and server schemas stay as they are.
- **No migration** (user, 2026-12-12). Nothing is public before M5, so only development devices can hold two protocols
  that share a target id from before this change.

## Consequences
- An archived target (P-21) never returns: a later import of the same library protocol gives its targets new ids. Its
  entries stay, for statistics (#168 decides how they are labelled).
- The starter protocol keeps its fixed id and target ids (P-8). When it is saved again after a "Delete protocol, keep
  data", it shows its old entries again. That is the same protocol coming back, not two protocols sharing a target.
- Simpler code: the "held by another saved protocol" set in the data layer goes, with its tests and its UI wording.
- Data from before this change can still have two protocols sharing a target id. On those devices, "Delete protocol
  and data" on one also deletes the other's entries for the shared targets. Clearing local data removes the risk.
- ADR 0032's level rule stays as it was: saving a level the target no longer has keeps it as recorded, `levelId`
  included. Only the reason changes: the level was deleted, not missing from another protocol's copy.
