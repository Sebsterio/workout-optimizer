# General

## Purpose
An app for tracking and planning workouts at whatever level of detail the user wants. Later, also a tool for personal
trainers to manage their clients' protocols remotely and review their results.

| ID | Goal | When |
|---|---|---|
| G-1 | Log entries quickly, during or after a workout. | v1 |
| G-2 | Track recovery: an entry's level marks the recovery days it requires, so the user doesn't train that target again too soon. | v1 |
| G-3 | Plan workouts quickly, for example by duplicating an entry to other days. | v1 |
| G-4 | Customize protocols in every aspect. | v1 |
| G-5 | Browse and import protocols that other users published in the public library. | v1 |
| G-6 | Share protocols: publish to the library (v1), or send one to a specific person (later). | v1, later |
| G-7 | Statistics: basic statistics (v1), deeper analytics later ([statistics.md](statistics.md)). | v1, later |
| G-8 | Trainers manage and supervise their clients' protocols and review their results. | later |

## Concepts
The spec, the UI and the code use the terms below. The last column gives the code's names (M4a aligned them with the
spec; before it, the code said program, field, param and log entry).

| Term | Meaning | In the code |
|---|---|---|
| Protocol | A named collection of targets. A user can keep several; one is current, and the tracker shows its targets. | `ProtocolData`, `SavedProtocol` |
| Starter protocol | The built-in protocol (id `standard`) that the app saves on first start ([P-8](protocols.md)). | `starter-protocol.ts` |
| Target | One item of a protocol, shown as one tracker row. It can stand for a body part (arms), a muscle group (chest, core), a type of activity (cardio, yoga) or a specific exercise (squats). It has a name, an optional description, an icon, metrics and levels. | `Target`, `targetId` |
| Hidden target | A target kept in its protocol but not shown in the tracker, and restorable ([P-22](protocols.md)). | `hidden` |
| Archived target | A target removed from its protocol whose entries are kept ([P-21](protocols.md)). | none (not in the protocol) |
| Sources | The protocols a protocol was imported from, with their authors; not editable ([P-14](protocols.md)). | `sources` |
| Metric | A measurable detail of a target, such as sets, reps, weight, duration or distance: a number or a checkbox, with a default value. | `Metric`, `metrics` |
| Level | One of a target's intensity options: a label, an intensity, and the days of recovery it requires. | `levels` (`intensity`, `recovery`) |
| Tracker | The main page: a grid of the current protocol's targets (rows) along the timeline. | `tracker` |
| Timeline | The tracker's horizontal axis: one column per day. | none |
| Entry | What one tracker cell holds: one target on one day. It has details, a level and notes, each optional. | `EntryData`, `entries` |
| Details | An entry's lines. | `details` |
| Line | One line of an entry's details: a value for each of the target's metrics (one can be missing, [M-4](tracker.md)), and a Done box. A *log* when Done is ticked; a *plan* otherwise. | `Line` (`values`, `done`) |
| Planned / done level | An entry's level is either planned (intended) or done (performed). | `EntryLevel` (`done`) |
| Recovery tail | The shading after a level, across the days of recovery it requires. | `recoveryTailDays`, `getRecoveryTail` |
| Library | The public collection of published protocols ([P-9](protocols.md)). | `library`, `PublicProtocol` |
| Guest mode | Using the app without an account; the data stays on the device. Its button reads "Continue as guest". | `mode: "guest"`, `isGuest` |

## Two independent systems
An entry records two things that don't depend on each other:

| | Details | Level |
|---|---|---|
| Records | What was done or is planned, in the target's metrics (sets, reps, kg…) | How hard it was, and so how much recovery it needs |
| Made of | Lines, each a log or a plan | At most one level, planned or done |
| Shown as | Text in the cell; logs and plans in different font styles | The cell's style (colour, elevation…) and the recovery tail after it |
| Statistics | Its own set | Its own set |

A cell can hold lines and no level, a level and no lines, or both. Ticking a line never changes the level's state, and
the level's state never changes a line.

## Naming
Decided by the user on 2026-12-05.
- Words to avoid, and why:
  - "exercise" for a cell: in everyday use, a target such as squats is an exercise;
  - "field": it collides with form fields;
  - "focus": it collides with keyboard focus;
  - "row" for a line in a cell: rows are the tracker's targets;
  - "params" for a line's values: metrics are definitions, and a line holds values;
  - "rest", "program", "catalog", and "offline", "incognito" or "local" for guest mode.
- Duplicate's chosen cell is its *destination*, since "target" names a protocol item.
- In code, `event.target` is unrelated; domain code uses `Target`, `targetId` and `targets`.

## App-wide
Navigation, fallbacks and accessibility that no single area owns. Signing in and accounts stay out of scope (see the
[README](README.md)).
- **A-1** Until the user chooses guest mode or signs in, every URL shows the start page. *(today)*
- **A-2** An unknown URL shows a not-found view with a link home. So does a protocol URL whose id isn't saved, and a
  protocol list that doesn't exist. *(today)*
- **A-3** Each saved protocol's editor has its own URL, `/protocols/<id>/edit`. The 2020 app's `/edit-program` URL
  leads to the Private list (P-1). *(today)*
- **A-4** An unexpected error shows a message with **Try again** instead of a blank page. Going to another page clears
  it. *(today)*
- **A-5** When the saved settings name no saved protocol (none is set, or it was deleted without P-7 choosing the next
  one, for example on another device), the current protocol is the starter protocol if it is saved, and otherwise the
  first saved protocol by name. With no protocol saved there is no
  current one until the starter is saved again (P-8). *(today)*
- **A-6** In guest mode, the user's data stays on the device: it survives a reload, and no sync request is made. *(today)*
- **A-7** A scrollable area, such as the tracker's grid or a preview's details, can be reached with the keyboard and
  has a name. *(derived from the WCAG 2.2 AA target)*
- **A-8** While a dialog is open, the page behind it is inert: Tab and the pointer can't reach it (user, 2026-12-12).
  Escape closes the dialog, as its Cancel does. *(today for the confirmation dialogs; the user decided it for the Entry
  modal, M-19)*
