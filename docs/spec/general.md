# General

## Purpose
An app for tracking and planning workouts at whatever level of detail the user wants. Later, also a tool for personal
trainers to manage their clients' programs remotely and review their results.

| ID | Goal | When |
|---|---|---|
| G-1 | Log exercises quickly, during or after a workout. | v1 |
| G-2 | Track rest: an exercise's level marks the rest days it requires, so the user doesn't train that part again too soon. | v1 |
| G-3 | Plan workouts quickly, for example by duplicating an exercise to other days. | v1 |
| G-4 | Customize programs in every aspect. | v1 |
| G-5 | Browse and import programs that other users published in the public catalog. | v1 |
| G-6 | Share programs: publish to the catalog (v1), or send one to a specific person (later). | v1, later |
| G-7 | Statistics: basic statistics (v1), deeper analytics later ([statistics.md](statistics.md)). | v1, later |
| G-8 | Trainers manage and supervise their clients' programs and review their results. | later |

## Concepts
| Term | Meaning | In the code today |
|---|---|---|
| Program | A named collection of fields. A user can keep several; one is current, and the tracker shows its fields. | `Program`, `ProgramData` |
| Field | One item of a program, shown as one tracker row. It can stand for a body part (arms), a muscle group (chest, core), a type of activity (cardio, yoga) or a specific exercise (squats). It has a name, an optional description, an icon, params and levels. | `Field` |
| Param | A measurable detail of a field, such as sets, reps, weight, duration or distance: a number or a checkbox, with a default value. | `params` (2020: `details`) |
| Level | One of a field's intensity options: a label, an intensity, and the days of rest it requires. | `levels` |
| Tracker | The main page: a grid of the current program's fields (rows) by days (columns). | `tracker` |
| Exercise | What one tracker cell holds: one field on one day. It has details, a level and notes, each optional. | `LogEntry`, `Entry` |
| Details | An exercise's rows. | `params` (one row since M4) |
| Row | One line of an exercise's details: a value for each of the field's params, and a Done box. A *log* when Done is ticked; a *plan* otherwise. | none since M4 |
| Planned / done level | An exercise's level is either planned (intended) or done (performed). | none |
| Hidden field | A field kept in its program but not shown in the tracker, restorable ([P-22](programs.md)). | none |
| Archived field | A field removed from its program whose exercises are kept ([P-21](programs.md)). | none |
| Sources | The programs a program was imported from, with their authors; not editable ([P-14](programs.md)). | none |
| Rest tail | The shading after a level, across the days of rest it requires. | "recovery" |

## Two independent systems
An exercise records two things that don't depend on each other:

| | Details | Level |
|---|---|---|
| Records | What was done or is planned, in the field's params (sets, reps, kg…) | How hard it was, and so how much rest it needs |
| Made of | Rows, each a log or a plan | At most one level, planned or done |
| Shown as | Text in the cell; logs and plans in different font styles | The cell's style (colour, elevation…) and the rest tail after it |
| Statistics | Its own set | Its own set |

A cell can hold rows and no level, a level and no rows, or both. Ticking a row never changes the level's state, and the
level's state never changes a row.

## Naming notes
These names are provisional; the naming review settles them.
- The draft used "exercises" both for a program's items and for tracker cells. Here, a program's items are fields, and
  a cell holds an exercise.
- The draft called rows "entries", which collides with the code's `LogEntry` (a whole cell).
- "Programme" is spelled "program", as in the code.
