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
The spec, the UI and the code use the terms below. The last two columns give the code's names today and after the
alignment milestone's rename.

| Term | Meaning | Code today | Code after the rename |
|---|---|---|---|
| Protocol | A named collection of targets. A user can keep several; one is current, and the tracker shows its targets. | `Program`, `ProgramData` | `Protocol`, `ProtocolData` |
| Starter protocol | The built-in protocol (id `standard`) that the app saves on first start ([P-8](protocols.md)). | `starter-program.ts` | `starter-protocol.ts` |
| Target | One item of a protocol, shown as one tracker row. It can stand for a body part (arms), a muscle group (chest, core), a type of activity (cardio, yoga) or a specific exercise (squats). It has a name, an optional description, an icon, metrics and levels. | `Field`, `fieldId` | `Target`, `targetId` |
| Hidden target | A target kept in its protocol but not shown in the tracker, and restorable ([P-22](protocols.md)). | none | `hidden` |
| Archived target | A target removed from its protocol whose entries are kept ([P-21](protocols.md)). | none | none (not in the protocol) |
| Sources | The protocols a protocol was imported from, with their authors; not editable ([P-14](protocols.md)). | none | `sources` |
| Metric | A measurable detail of a target, such as sets, reps, weight, duration or distance: a number or a checkbox, with a default value. | `Param`, `params` (2024: `details`) | `Metric`, `metrics` |
| Level | One of a target's intensity options: a label, an intensity, and the days of recovery it requires. | `levels` (`intensity`, `rest`) | `levels` (`intensity`, `recovery`) |
| Tracker | The main page: a grid of the current protocol's targets (rows) along the timeline. | `tracker` | `tracker` |
| Timeline | The tracker's horizontal axis: one column per day. | none | `timeline` |
| Entry | What one tracker cell holds: one target on one day. It has details, a level and notes, each optional. | `LogEntry`, `logEntry` | `Entry`, `entry` |
| Details | An entry's lines. | `params` (one flat record since M4) | `details` |
| Line | One line of an entry's details: a value for each of the target's metrics (one can be missing, [M-4](tracker.md)), and a Done box. A *log* when Done is ticked; a *plan* otherwise. | none since M4 | `Line` (`values`, `done`) |
| Planned / done level | An entry's level is either planned (intended) or done (performed). | none | `level.done` |
| Recovery tail | The shading after a level, across the days of recovery it requires. | `restLookback`, "Recovery" (UI) | `recoveryTail` |
| Library | The public collection of published protocols ([P-9](protocols.md)). | `library`, `PublicProgram` | `library`, `PublicProtocol` |
| Guest mode | Using the app without an account; the data stays on the device. Its button reads "Continue as guest". | `mode: "local"`, `isIncognito`, "Use offline" | `mode: "guest"`, `isGuest` |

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
