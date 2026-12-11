# 0028. M4 runs unattended on an integration branch

- Date: 2026-12-03
- Status: Superseded by [0030](0030-milestone-runs.md), itself superseded on 2026-12-11; its hooks are now one
  `.claude/hooks/guard.mjs` ([0011](0011-agent-autonomy.md))
- Amends: [0011](0011-agent-autonomy.md) for the duration of M4

## Context
M4 is 12 sequential steps (#87–#98), and every step changes app source. Under ADR 0011 the user merges each one, so an
unattended run would stop 12 times. The user wants M4 to run as autonomously as is reasonably safe while keeping
control of `main`. Native Windows has no Bash sandbox, Claude acts through the user's GitHub account, and Claude
Approvals (Team and Enterprise plans only) isn't available.

## Decision
- **Integration branch.** `m4` is branched from `main`. Each step is a PR into `m4`. Claude may squash-merge a step PR
  into `m4` when:
  - `ci-pass` is green on the PR's head;
  - the reviewer agent approves;
  - the PR changes no guardrail path (`.claude/**`, `.github/**`, `CLAUDE.md`, `.env` files).
- **Main.** Nothing reaches `main` until the user merges `m4` → `main` at the end, as a rebase-merge, so `main` keeps
  one commit per step. Issues close on that merge. ADR 0011 still governs PRs into `main`.
- **Guardrails are the user's during the run.** Claude doesn't edit guardrail files. When a step needs a change there,
  Claude posts the diff on a tracking issue and the user applies it.
- **Enforced, not just instructed:**
  - Rulesets on `main` and on `m4`: PR and `ci-pass` required, no force push, no deletion.
  - `guard-push.mjs`: no direct or force push to `main` or `m4`.
  - `guard-merge.mjs`: the merge conditions above, ADR 0011 for `main`, and no repo-admin `gh` commands.
  - `guard-edit.mjs`: no edits to guardrail files, and no `.env` access.
  - The user-level copies of these hooks run from outside the repo (`install-user-guards.mjs`), so an edit inside the
    repo can't switch them off.
- **Design.** Small design choices were written into the issues before the run. The step 7 contract shape and the sync
  wire format are drafted first and approved by the user: the run's one planned stop.
- **Running it:**
  - Steps run sequentially, in two sessions (steps 1–6, then 7–12), in auto mode.
  - The `m4-run` skill is the runbook.
  - `CLAUDE_CODE_RETRY_WATCHDOG=1` makes a usage limit pause the run rather than end it.

## Consequences
- The user reviews M4 once, as a whole, plus any step PR they choose while it runs. The reviewer agent and CI stand in
  for the user's per-step review. CI gains lint, typecheck, test-guard and hooks jobs, and also runs on pushes to `m4`.
- A late objection costs rework on `m4`, not on `main`.
- The shell checks in `guard-edit.mjs` are heuristics. The merge guard's path check and the user's final review are
  the backstops.
- When M4 closes, the user removes the user-level hooks (`install-user-guards.mjs --uninstall`), and this ADR is
  marked superseded or kept for the next run.
