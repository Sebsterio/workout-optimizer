# Milestone runs: start and end checklist

How to run a milestone unattended on a `run/<milestone>` branch. Policy: [ADR 0030](decisions/0030-milestone-runs.md).
Runbook for Claude: `.claude/skills/milestone-run/SKILL.md`. In the commands, `<m>` is the milestone in lower case
(`m4b`) and `<M>` as written (`M4b`).

## Start (the user, with Claude's help for steps 1 and 3)
1. The epic lists the ordered step issues, each with a "Done when". Planned stops are marked in the epic.
2. Create the branch from `main`: `git push origin main:refs/heads/run/<m>` (the push guard blocks Claude here).
3. Open the tracking issue "<M>: guardrail changes requested".
4. Confirm the root `.env` has the variables the steps need (check by name; never print values).
5. `node .claude/hooks/run.mjs start --milestone <M> --epic <n> --tracking <n>`: writes the marker and installs the
   user-level guards (backup at `~/.claude/settings.json.bak-run`).
6. Launch Claude so a usage limit pauses the run instead of ending it (PowerShell:
   `$env:CLAUDE_CODE_RETRY_WATCHDOG='1'; claude`), and switch to auto mode.
7. Type `/milestone-run`.

## End
1. Claude opens `run/<m>` → `main` with the final review (reviewer agent, `xhigh`).
2. The user applies the diffs left on the tracking issue, reviews the PR and rebase-merges it.
3. `node .claude/hooks/run.mjs end`: removes the marker and the user-level guards.
4. The user runs `/doctor prompt-audit`; Claude audits and prunes the instructions.
5. Archive the milestone's section in ROADMAP-ARCHIVE.md. Keep `run/<m>`: the ruleset blocks its deletion, and the step
   PRs link to its original commits.
