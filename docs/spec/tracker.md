# Tracker

## Grid
- **T-1** Columns are days: the past to the left, the future to the right.
- **T-2** On opening, today's column is in the middle.
- **T-3** The grid scrolls horizontally without end, in both directions.
- **T-4** Rows are the current program's fields, in program order. Each row header shows the field's icon and name.
  *(derived)*
- **T-5** Clicking a row header opens that field's editor. *(today)*

## Cells
- **T-6** The cell's style (colour, elevation…) shows its level's intensity. A planned level and a done level look
  clearly different, for example outlined versus filled.
- **T-7** Rest tail: a level with a rest of N days shades the same row's next N days. The tail starts at the exercise's
  cell and fades with distance. A planned level's tail differs from a done level's tail in the same way their cells
  differ.
- **T-8** The cell's text shows its rows, one line per row, with the param values joined (e.g. `3-10-20`, checkboxes as
  Y/N; *today*, the format is open). Log rows and plan rows use different font styles, for example lighter or thinner
  for plans.
- **T-9** *(open)* How a tail shows on a day that has its own level, and which wins when tails overlap, planned and done
  ones included. Today, a cell with its own level shows no tail, and the tail with the most rest left wins.

## Exercise modal
Clicking a cell opens the Exercise modal for that field and day.

Header and notes:
- **M-1** The title is "Add exercise" for an empty cell, and "Edit exercise" otherwise.
- **M-2** The modal shows the field's name, the date and the field's description (if any).
- **M-3** A Notes box holds free text for this exercise (this field on this day), not for the field.

Details:
- **M-4** A list of rows. Each row has one input per param (a number box or a checkbox, as the program defines it) and
  a Done box. A ticked row is a log; an unticked one is a plan.
- **M-5** An empty cell opens with no rows. Rows are optional: an exercise can have a level and no rows.
- **M-6** Under the list, **Add log** shows on today and past days, and **Add plan** on today and future days. A new row
  starts with the field's default values, with Done ticked (log) or unticked (plan).
- **M-7** Each row can be removed. *(derived from the 2020 app)*
- **M-8** On a future day, Done can't be ticked.
- **M-9** Plans don't expire: on a past day, plan rows stay plans, and the user can tick them done later.

Level:
- **M-10** The section lists the field's levels, each with its label and its rest, and a Custom button.
- **M-11** An exercise has at most one level, either planned or done. The selected level's button shows which:
  half-selected for planned, fully selected for done. The level has no Done box.
- **M-12** Tapping a level sets it as the exercise's level, saves the exercise (with any other edits) and closes the
  modal. The day decides the level's state:

  | Day | A tap sets the level as |
  |---|---|
  | Past | done |
  | Today | planned or done, as the switch says (M-13) |
  | Future | planned |

  Levels can't be planned for the past or done in the future. A level planned earlier stays planned after its day
  passes, like plan rows; tapping a level then logs it as done. *(the last part is derived)*
- **M-13** On today's cells only, the section has a **Planning / Logging** switch. It starts at Logging each time the
  modal opens. *(the starting position is derived)*
- **M-14** When the exercise has a level, a **Clear level** button removes it, saves and closes the modal. If the
  exercise then holds nothing (no rows, no notes), it is deleted. *(the deletion is derived)*
- **M-15** **Custom** shows inputs for an intensity (0–10) and a rest (0–14 days) instead of the level buttons, and Save
  writes them. Their state follows M-12: past done, future planned, today as the switch says. *(derived)*
- **M-16** Assistive technology announces the selected level, whether it is planned or done, and the switch's position.
  *(derived from the WCAG 2.2 AA target)*

Buttons:
- **M-17** **Delete** removes the whole exercise. It is disabled for an empty cell. *(open: ask for confirmation?)*
- **M-18** **Duplicate** copies the exercise to another cell (see Duplicate). It is disabled for an empty cell.
- **M-19** **Cancel** closes the modal and discards the edits.
- **M-20** **Save** saves the edits and closes the modal.

## Duplicate
- **D-1** Duplicate hides the modal and puts the grid in pick mode; the next cell clicked is the target. *(open: how to
  leave pick mode without picking)*
- **D-2** The modal reopens on the target, prefilled with a copy of the source's rows, level (with its state) and notes.
  Nothing is written until Save; Cancel leaves the target as it was.
- **D-3** If the target already holds an exercise, the app asks for confirmation; saving replaces it.
- **D-4** The copy keeps every state, except on a future day, where done rows become plans and a done level becomes
  planned. *(derived)*
- **D-5** *(open)* Whether Duplicate copies the saved exercise or the modal's unsaved edits. Today it copies the saved
  exercise.

## Quick level *(later)*
Sets a level from the grid without opening the modal.
- **Q-1** It is triggered by an interaction other than the click that opens the modal. The candidates are a long press,
  a double click, or a Quick level mode that changes what a click does, like Duplicate's pick mode. *(open)*
  Recommendation: the mode. A double click delays every single click, a long press fights scrolling on touch screens,
  and a mode also works from the keyboard.
- **Q-2** On a today or past cell with a planned level, it marks the level done.
- **Q-3** On any other cell (no level, or a done level), it steps through the field's levels in order, then back to
  none. The new level is done on today or a past day, and planned on a future day. *(derived: the return to none, and
  the day rule)*
- **Q-4** On a future cell with a planned level, it steps to the next level, because the level can't be marked done.
  *(derived)*
- **Q-5** Rows and notes stay as they are.

## Open questions
- T-8 cell format, T-9 tails, M-17 confirmation, D-1 leaving pick mode, D-5 unsaved edits, Q-1 trigger.
- How a field's exercises change when its params or levels change. (Switching programs keeps every exercise, and
  programs that share a field share its history: [P-5](programs.md), P-13. Deleting a field: P-21.)
