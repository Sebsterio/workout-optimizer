# Programs

The Programs page (`/programs/private` and `/programs/public`), the program editor, the field editor, the public
library and publishing. Everything here works without an account except publishing (P-31).

## Programs page
- **P-1** Two buttons switch between the Private list (the user's saved programs) and the Public list (the library).
  The active list's button is disabled. `/programs` opens the Private list. *(today)*
- **P-2** The Private list shows the saved programs: the current one first, then the rest by name, A to Z. *(today;
  the 2024 app ordered them by recency)*
- **P-3** Each program shows Activate, Edit, Duplicate and Delete. The current program is highlighted, and its Activate
  is disabled. *(today)*
- **P-4** Activate makes the program current, and the tracker then shows its fields (T-4).
- **P-5** Duplicate saves a copy named "<name> (copy)", which doesn't become current. The copy keeps the field ids, so
  both programs share each field's history (P-13), and it inherits the sources (P-14).
- **P-6** Delete asks for confirmation, with three choices:

  | Choice | Program | Exercises of its fields |
  |---|---|---|
  | Cancel | kept | unchanged |
  | Delete program, keep data | deleted; its fields are archived (P-22) | kept, in statistics |
  | Delete program and data | deleted | deleted *(open: see Open questions)* |

- **P-7** Deleting the current program makes the first remaining program (by name) current. When none is left, the
  starter program (P-8) is saved again and made current. When the only saved program isn't the starter, Delete reads
  "Reset"; when it is the starter, Delete is disabled. *(today)*

## Starter program
- **P-8** On first start, and after local data is cleared, the app saves the starter program "Standard program" (id
  `standard`) and makes it current. *(today)* Its contents are:
  - 8 fields: cardio, arms, chest, core, back, glutes, quads and calves;
  - each with 3 levels, Light, Medium and Hard (intensity 1 to 3). Rest is 0, 0 and 1 days for cardio and 0, 1 and 2
    for the rest;
  - params: sets 1, reps 10 and kg 20 for strength fields; mins 20 and km 2 for cardio.

  Its description is placeholder text. *(open)*

## Public library
- **P-9** The Public list shows published programs, newest first, 20 at a time. Each shows its name, its author and a
  View button. **More** loads the next 20, and hides when none are left. (Today, More fetches the same 20 again.)
- **P-10** Programs the user has already saved are greyed out. *(today)*
- **P-11** Browsing and saving need the network, not an account. An empty library shows an empty list; a failed load
  shows an error. *(today)*
- **P-12** View opens a preview: the name, "By <author>, published <date>", the description, the sources (P-14) and
  the fields. Its buttons are Back, Save (it reads "Saved" once saved), and Activate, which saves if needed, makes the
  program current and goes to the Private list. *(today, except the sources)*
- **P-13** Save imports the program as an ordinary private program, edited in place like any other. It keeps the
  published copy's id and its field ids, so saving it again adds nothing. *(today; the 2024 app made a "(custom)" copy
  on the first edit, only to avoid changing another user's program, which the immutable library copies now prevent)*

## Sources
- **P-14** A program keeps a list of its sources: each program it was imported from, with that program's name and
  author. Importing a program adds its source to the list it already has, so the whole chain is kept. The list is
  separate from the description, and the user can't edit it. The editor and the preview show it. A duplicate inherits
  it. *(the display and the inheritance are derived)*

## Program editor
- **P-15** The editor has a name (1 to 100 characters, trimmed) and a description (up to 2000), with Cancel and Save,
  which are enabled once something changes. Cancel restores the saved values. **Done** goes back, or to the Private
  list. *(today)*
- **P-16** The field list shows each field's icon and name, with Edit, Duplicate, Up, Down and Delete. Up and Down swap
  a field with its neighbour, and do nothing at either end. *(today; the 2024 app wrapped around)*
- **P-17** **Add field** adds a blank field at the end of the list and opens its field editor. Cancel in that editor
  discards the new field. *(the discard is derived)*
- **P-18** Duplicate inserts a copy before the original, named "<name> (copy)", with a new id, so the copy has its own
  history. *(today)*
- **P-19** A program holds at most 30 fields. At 30, Add field and Duplicate are disabled. *(today)*
- **P-20** Hidden fields (P-22) are listed in a collapsed **Hidden** section under the field list, each with **Show**,
  which returns it to the end of the list. *(the position is derived)*

## Deleting a field
- **P-21** Delete asks for confirmation, with four choices:

  | Choice | The field | Its exercises |
  |---|---|---|
  | Cancel | unchanged | unchanged |
  | Hide | stays in the program, hidden (P-22) | kept, in statistics |
  | Archive | leaves the program; it returns only if a program holding it is imported again | kept, in statistics |
  | Delete | leaves the program | deleted *(open: see Open questions)* |

- **P-22** A hidden field isn't shown in the tracker and isn't published (P-31). Duplicating its program keeps it
  hidden. Show restores it with its history (P-20).
- **P-23** *(later)* Cleaning up or compacting exercises whose field is in no program.

## Field editor
- **P-24** Four tabs: Description, Icon, Parameters and Levels, with Cancel and Save. *(today)*
- **P-25** The name is 1 to 50 characters and unique within the program. The description is optional, up to 1000.
  *(today)*
- **P-26** The icon comes from a fixed set. *(today)*
- **P-27** Up to 4 params. Each has a label (1 to 30 characters, unique within the field), a type (number or checkbox)
  and a default value. A new number param defaults to 1, a checkbox to unticked. *(today)* Done is built into every row
  (M-4), so it isn't a param, and the label "done" is no longer reserved. *(derived)*
- **P-28** Up to 6 levels. Each has a label (1 to 30 characters, unique within the field), an intensity (0 to 10) and a
  rest (0 to 14 days); out-of-range numbers are rounded and clamped. A new level is labelled "new", with intensity 1
  and rest 1. The order here is the order in the Exercise modal (M-10). *(today; the order is derived)*
- **P-29** A field needs at least one level or one param; Save refuses it otherwise. *(later: field types without
  either, such as a binary field; revisit after v1)*
- **P-30** Save keeps the field's id, so its exercises stay attached through renames and edits. *(today)*

## Publishing
- **P-31** The program editor shows **Publish** to signed-in users only. Publishing copies the name, the description,
  the visible fields (not hidden ones) and the sources to the library, as a new copy with the user's name as author.
  The copy can't be changed afterwards: each Publish makes another copy, and v1 has no update and no unpublish. The
  button reads "Published" until the page reloads. *(today, except the hidden fields and the sources)*
- **P-32** On Publish, the publisher chooses **Allow others to republish**, ticked by default. When it's off, a copy
  imported from it (and that copy's duplicates) can be edited, but its Publish button is disabled, with the reason.
- **P-33** *(later)* Sending a program to a specific person (G-6).

## Open questions
- P-6 and P-21: field ids are shared between programs (P-5, P-13). Does deleting data also delete the exercises of
  fields that another saved program still uses? Recommendation: keep those.
- P-8: the starter program's description.
- How a field's exercises change when its params or levels change (also open in [tracker.md](tracker.md)).
