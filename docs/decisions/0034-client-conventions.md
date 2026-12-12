# 0034. Client code conventions

- Date: 2026-12-12
- Status: Accepted
- Builds on: [0022](0022-state-dexie.md) (Dexie behind a data layer, UI state in React)

## Context
The [2026-12-11 audit](../audits/2026-12-11/final-synthesis.md) traced the client's data-loss bugs to conventions that
were never written down. An action carried a copy of the record from an old render (A1-01, A2-01), an editor moved on
before its write had committed (A1-02), and drafts weren't tied to what they edit. Imports also cross the layers that
ADR 0022 describes: `data/` and `sync/` import each other, and the sync service uses Dexie directly (#197).

M4c (#211) fixes these. This record states the rules, so that later milestones keep to them. The user approved their
outline with the M4c plan on 2026-12-12; the details are Claude's proposal.

## Decision

### 1. Layers
In `client/src/`, a folder imports only from itself and from the folders listed here. Type imports count too.

| Folder | May import |
|---|---|
| `utils`, `assets` | nothing |
| `routes/paths` | nothing |
| `api` | `utils` |
| `data` | `utils` |
| `sync` | `api`, `data`, `utils` |
| `contexts` | `api`, `data`, `sync`, `utils` |
| `components` | `utils`, `assets` |
| `containers` | everything above |
| `routes` (the route table) | `containers`, `components`, `assets`, `utils` |

- Only `containers/app` and `index.tsx`, which put the app together, may import the route table.
- Only `data/` imports Dexie, and only `data/` uses its `db.ts` and `write.ts`. Other folders call its read hooks and
  its write functions.
- `data/` doesn't know about sync. The sync service subscribes to local writes, and whatever has to pause sync around
  a data operation does so from `sync/` or above.
- `components/` are generic: they get everything through props.

**Enforced by** ESLint's built-in `no-restricted-imports`, per folder (M4c step 12).

### 2. Actions carry ids
- An action, a modal's payload or a write names what it acts on by stable id: a target id and an absolute date
  (`YYYY-MM-DD`), a protocol id, or a protocol id and a target id. It never carries a copy of the record, an index, or
  a day relative to today.
- Whoever acts on the record reads it at that moment, through `data/`. A change to part of a record patches the
  current one, inside one transaction.
- Two exceptions carry data: Undo, because the deleted record is what it restores, and a library protocol, which can't
  change and may not be saved on the device.

**Enforced by** the typed modal payload (step 8), the tests of #212 and #213, and review.

### 3. The editing feature owns its draft
- Unsaved input is React state inside the editor. The modal context holds only which editor is open and on what, plus
  an initial draft where the spec asks for one (Duplicate, D-2).
- An editor is keyed by what it edits (React `key`: target id and date, or protocol id and target id), so a draft
  can't move to another record.
- A record that changes while its editor is open doesn't rewrite the draft. The save decides, against the current
  record.

**Enforced by** the tests of #214, and review.

### 4. Wait for the local commit, never for the cloud
- When the next step depends on a write (closing an editor, starting Duplicate's pick, removing the Undo toast,
  navigating), it awaits the `data/` function first. While that is pending, the same action can't be submitted again.
- If the write fails, the draft or toast stays, and the user sees the failure.
- Nothing in the UI waits for sync.
- `useReport` is only for a write that nothing waits on, such as Activate in the Private list.

**Enforced by** a test with a rejected write for each such transition (step 5), and review.

### 5. Failures
| What happened | What the code does | What the user sees |
|---|---|---|
| A write or request the user started fails | throws an `Error` with a readable message | the alert (`showAlert(errorMessage(error))`) |
| Input isn't valid | doesn't write | the alert |
| An expected outcome that needs its own next step, such as an entry changed elsewhere (M-24) or an Undo that was overtaken (M-17) | the `data/` function returns it as a typed result | the dialog or toast the spec names |
| Sync fails | sets the sync status and retries later | the sync indicator, not an alert; an expired session does alert |
| Rendering or a live read fails | throws | the error boundary, with Try again (A-4) |

An error is swallowed only with a comment that says why.

**Enforced by** review.

### 6. Naming
- Files are kebab-case. `x.page.tsx` is a route's page, `x.container.tsx` connects data and contexts to the
  presentational `x.tsx`, and a hook with its own file is `use-x.ts`.
- Callback props are `onX`, and the functions passed to them `handleX`.
- Write functions in `data/`: `save` creates or replaces a whole record, `update` patches part of the current one by
  id, `set` changes a setting, and `delete` and `duplicate` do what they say. `put` is for the low-level writes
  inside a `write()` transaction.
- New and changed code follows this. Nothing is renamed for its own sake.

**Enforced by** review: a file-name lint rule would need another package.

## Consequences
- `.claude/rules/client.md` summarizes these rules for whoever edits `client/src/`, and links here.
- Code that breaks a rule today is fixed by the M4c step that owns it. The import rules turn on in step 12, together
  with the moves they need.
- No folders move, and there is no command framework or blanket split into containers and views: the audit found no
  payoff for either. Containers may keep importing each other.
