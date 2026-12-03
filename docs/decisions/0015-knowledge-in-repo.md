# 0015. Project knowledge lives in the repo

- Date: 2026-12-02
- Status: Accepted

## Context
Sessions run both locally and in the cloud. Auto memory stays on one machine and never reaches cloud sessions. Long
instruction files also go stale and start to contradict themselves.

## Decision
- Project knowledge lives in the repo.
- Record each correction or recurring lesson in the narrowest place that fits:
  - a nested `CLAUDE.md` for one area;
  - `.claude/rules/` with `paths:` for file-type conventions;
  - a skill for a repeatable procedure;
  - an ADR for a decision.
- Keep the root `CLAUDE.md` under 100 lines.
- At the end of each milestone, run `/doctor prompt-audit` and prune stale or conflicting instructions. (Note,
  2026-12-03: `/doctor` is a built-in command only the user can run; Claude audits the instructions itself.)

## Consequences
- No project facts go into auto memory.
- Every milestone's done condition includes the pruning step.
- Instructions are reviewed like code: they change only through PRs, and an agent never merges its own changes to
  `.claude/**` or `CLAUDE.md`.
