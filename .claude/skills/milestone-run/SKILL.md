---
name: milestone-run
description: Runbook for an unattended milestone run on a run/<milestone> branch (ADR 0030). The user starts it with /milestone-run; the session-pointer hook points back here after compaction or a resume.
disable-model-invocation: true
---

# Milestone run

You run a milestone's step issues with no one watching. Policy: [ADR 0030](../../../docs/decisions/0030-milestone-runs.md).
Precedence: the step issue (including any "Plan review additions") > the ADRs > this runbook > CLAUDE.md.

## Parameters

`node .claude/hooks/run.mjs status` prints the run marker: the milestone `<M>`, the branch `run/<m>`, the epic and the
tracking issue "<M>: guardrail changes requested". The epic lists the ordered step issues and marks the planned stops.
If no run is active, stop: the user starts runs (docs/milestone-runs.md).

## Start or resume

1. `git fetch`; `gh issue view <epic>` (the checklist); read docs/STATUS.md on `run/<m>`; read open comments on the
   current step issue and on the tracking issue.
2. If a step branch or PR is open, continue it rather than starting again.
3. Resume any subagent that a usage limit or compaction stopped (SendMessage). If that's refused, redo its task from
   the step branch's last commit.
4. If STATUS has a "Blocked" entry the user hasn't answered, don't work around it: end the session.

## The step loop (one step at a time, in the epic's order)

1. `git switch run/<m>; git pull`, then `git switch -c <prefix>/<m>-<n>-<short-name>` (prefix as in CLAUDE.md).
2. Read the issue and its ADRs. Plan the step in a few lines. Delegate the bulk work ([subagents.md](subagents.md)) and
   keep your own context for decisions and review. Commit in small, working commits; push the branch early.
3. Verify locally before the PR: `npm run typecheck`, `npm run lint`, `npm test`, `npm run client-build`,
   `npm run test:e2e`, and the step's own "Done when" commands.
4. Open the PR into the run branch (`gh pr create --base run/<m>`). The body: what changed, why, how it was verified
   (commands and results), every test rewritten or retired with its authority, and "Step <n> of #<epic> (#<issue>)".
   Don't write "Closes": issues close when the run branch reaches `main`.
5. Wait for CI in the background: `gh pr checks <pr> --watch --fail-fast` with `run_in_background`. Don't poll. If a
   job fails, read its log (`gh run view <id> --log-failed`), fix and push. Rerun a likely flake once
   (`gh run rerun <id> --failed`).
6. Run the **reviewer** agent on the PR (effort as in [subagents.md](subagents.md)). Fix its findings, or list the ones
   you defer in the PR as follow-up issues. After fixing a high-severity finding, run it again on the fix. Its verdict
   must be "approve".
7. Merge in two separate commands. First read the head SHA: `gh pr view <pr> --json headRefOid -q .headRefOid`.
   Then run, on its own, with the SHA written out:
   `gh pr merge <pr> --squash --delete-branch --match-head-commit <sha>`. Never chain it (`&&`, `;`, `$(…)`): guard-merge allows `gh pr merge` only as the whole command, and only into
   the active run's branch, with `ci-pass` green and no guardrail path changed.
8. Wait for the push run on the run branch to go green (`gh run list --branch run/<m> --event push --limit 1`, then
   `gh run watch <id> --exit-status` in the background).
9. Tick the step in the epic's checklist (edit the body), add the `fixed-in-<m>` label to every issue the step fixed,
   and comment on the step issue with the PR link. STATUS.md and LOG.md changes go in the step PR itself.

## Rules that hold in every step

- **Tests:** keep `npm test` and `npm run test:e2e` green. An expected-fail test flips only when its issue is fixed in
  the same PR. Never add `.skip`, `.only`, `.todo` or `fixme` (CI's test-guard fails on them). Deleting a test or
  loosening an assertion needs the issue's or the ADR's authority, named in the PR.
- **Packages:** only those the step's issue names, `@types/*` for packages in use, and a minimal bump that clears a
  confirmed blocker (log it in LOG.md with the error). Anything else is a stop.
- **CI contract:** keep the root scripts `client-build`, `test`, `test:e2e`, `lint` and `typecheck` working under those
  names. CI calls them.
- **Formatters:** run them on the files you changed, never on the whole repo (that would touch guardrail files).
- **Guardrail files** (`.claude/**`, `.github/**`, `CLAUDE.md`, `.env*`, the marker) are the user's during the run.
  When a step needs a change there, post the exact diff as a comment on the tracking issue, send a PushNotification,
  and carry on if the step can pass without it. If a hook blocks you, don't retry in another form.
- **Secrets:** never read, print or write `.env` files. If a step needs variables, its issue names them; if they're
  missing (the server refuses to start, a test says so), that's a stop.

## Stop and ask

Stop on any of these. Comment on the step issue: what happened, what you tried, the options and your recommendation.
Add a "Blocked" entry to docs/STATUS.md (in the open step PR, or else as a comment on the epic). Send a
PushNotification, then end the session. Steps are sequential, so nothing else is unblocked.

1. A planned stop marked in the epic. Draft what it asks for (for example a contract or a wire format) as a draft PR
   into the run branch, comment on the step issue with a short summary and the open questions, and stop. The next
   session starts from the user's answer.
2. A package the rules above don't cover.
3. A test would be deleted, skipped or loosened without authority.
4. An ADR conflicts with the code or with how a library really behaves, or a choice with lasting effect isn't settled
   by the issue or an ADR.
5. Secrets, `.env`, accounts, money, or deleting data in the dev database.
6. The reviewer finds a high-severity problem you can't fix within the step, or the same CI failure recurs 3 times.
7. Auto mode pauses, or a guard hook blocks something the step can't do without.

## Usage limits

The run is launched with `CLAUDE_CODE_RETRY_WATCHDOG=1`, so a request that hits the session or weekly limit waits for
the reset and then continues. After any long pause, do the "Start or resume" checks: subagent requests may have failed
instead of waiting. Before long work on a step, post its plan on the PR, so a resumed session can pick it up.

## End of the run (after the last step)

1. Run the reviewer (`xhigh`) on `git diff main...run/<m>` as a whole. Fix what it finds through step PRs.
2. Open the PR `run/<m>` → `main`, titled "<M>: <milestone title> (steps 1–<n>)". The body lists:
   - the step PRs;
   - `Closes` for every step issue, and every bug and security issue the run fixed;
   - the milestone's done condition from ROADMAP.md, checked item by item with its evidence;
   - the guardrail diffs still open on the tracking issue;
   - the final review.

   Note for the user: rebase-merge it, so `main` keeps one commit per step ([ADR 0029](../../../docs/decisions/0029-merge-methods.md)).

3. Send a PushNotification. The user merges it and follows the "End" list in docs/milestone-runs.md.
