---
name: m4-run
description: Runbook for the unattended M4 migration run (steps #87–#98, epic #28) - the step loop, merge conditions, stop rules, usage-limit recovery and subagent choices. Invoke at the start of an M4 session and again after compaction or a resume.
---

# M4 run

You run M4 (epic #28) with no one watching. Policy: [ADR 0028](../../../docs/decisions/0028-m4-integration-branch.md).
Precedence: the step issue (including its "Plan review additions" section) > the ADRs > this runbook > CLAUDE.md
(whose Commands section is pre-M4 until the user updates it; after step 1, the README and the step PRs are current).

## Sessions

- **Session A:** steps 1–6 (#87–#92), then the step 7 design draft (below). It ends when the draft is posted.
- **Session B:** steps 7–12 (#93–#98), from the design the user approved on #93. It ends when the m4 → main PR is
  open with the final review.

## Start or resume

1. `git fetch`; `gh issue view 28` (the checklist); read docs/STATUS.md on `m4`; read open comments on the current step
   issue and on the tracking issue "M4: guardrail changes requested".
2. If a step branch or PR is open, continue it rather than starting again.
3. Resume any subagent that a usage limit or compaction stopped (SendMessage). If that's refused, redo its task from
   the step branch's last commit.
4. If STATUS has a "Blocked" entry the user hasn't answered, don't work around it: end the session.

## The step loop (one step at a time, in order)

1. `git switch m4; git pull`, then `git switch -c <prefix>/m4-<n>-<short-name>` (prefix as in CLAUDE.md).
2. Read the issue and its ADRs. Plan the step in a few lines. Delegate the bulk work (table below) and keep your own
   context for decisions and review. Commit in small, working commits; push the branch early.
3. Verify locally before the PR: `npm test`, the lint and typecheck scripts once they exist, `npm run client-build`,
   `npm run test:e2e`, and the step's own "Done when" commands.
4. Open the PR into `m4` (`gh pr create --base m4`). The body: what changed, why, how it was verified (commands and
   results), every M2 test rewritten or retired with its reason, and "Step <n> of #28 (#<issue>)". Don't write
   "Closes": issues close when m4 reaches main.
5. Wait for CI in the background: `gh pr checks <pr> --watch --fail-fast` with `run_in_background`. Don't poll. If a
   job fails, read its log (`gh run view <id> --log-failed`), fix and push. Rerun a likely flake once
   (`gh run rerun <id> --failed`).
6. Run the **reviewer** agent on the PR (effort `xhigh` for steps 7–10). Besides the diff, ask it to check:
   - changes that could weaken CI without touching a guardrail file: `package.json` scripts, `vitest.config.mjs`,
     `playwright.config.mjs`, `scripts/vitest.mjs`, lint configs;
   - every test that was removed or loosened.

   Fix its findings, or list the ones you defer in the PR as follow-up issues. Its verdict must be "approve".

7. Merge in two separate commands. First read the head SHA: `gh pr view <pr> --json headRefOid -q .headRefOid`.
   Then run, on its own, with the SHA written out: `gh pr merge <pr> --squash --delete-branch --match-head-commit
<sha>`. Never chain it (`&&`, `;`, `$(…)`): the guard-merge hook allows `gh pr merge` only as the whole command.
   It also checks ci-pass, the head and the paths. After the merge, gh leaves you on `m4`, updated.
8. Wait for the `m4` push run to go green (`gh run list --branch m4 --event push --limit 1`, then
   `gh run watch <id> --exit-status` in the background).
9. Tick the step in #28's checklist (edit the body), add the `fixed-in-m4` label to every issue the step fixed, and
   comment on the step issue with the PR link. STATUS.md and LOG.md changes go in the step PR itself.

## Subagents (always set the model through the agent type; say which and why in one line)

| Work                                   | Agent       | Model, effort                                           |
| -------------------------------------- | ----------- | ------------------------------------------------------- |
| Mechanical upgrades, renames, codemods | migrator    | Sonnet, medium                                          |
| Tests (characterization or test-first) | test-writer | Sonnet; pass effort `high` for steps 8–9                |
| PR review                              | reviewer    | Opus, high; `xhigh` for steps 7–10 and the final review |
| Lookups, inventories                   | scout       | Haiku, low                                              |
| Surveys of unfamiliar code             | explorer    | Sonnet, low                                             |

Only one agent edits the working tree at a time, and that includes you. Ask for summaries with `path:line`, not file
contents.

## Rules that hold in every step

- **Tests:** keep `npm test` and `npm run test:e2e` green. An expected-fail test flips only when its issue is fixed in
  the same PR. Never add `.skip`, `.only`, `.todo` or `fixme` (CI's test-guard fails on them). Deleting a test or
  loosening an assertion needs the issue's or the ADR's authority, named in the PR.
- **Packages:** only those the step's issue names, `@types/*` for packages in use, and a minimal bump that clears a
  confirmed blocker (log it in LOG.md with the error). Anything else is a stop.
- **CI contract:** keep the root scripts `client-build`, `test`, `test:e2e`, `lint` and `typecheck` (once added)
  working under those names. CI calls them.
- **Lockfile conflicts:** regenerate with `npm install`; never hand-merge `package-lock.json`.
- **Formatters:** run them on the files you changed, never on the whole repo (that would touch guardrail files).
- **Windows:** PowerShell 5.1 has no `&&`. If :3000, :5000 or :5055 is still taken after a run, find the process
  (`netstat -ano | findstr :5055`) and end it by PID.
- **Guardrail files** (`.claude/**`, `.github/**`, `CLAUDE.md`, `.env*`) are the user's. When a step needs a change
  there, post the exact diff as a comment on the tracking issue "M4: guardrail changes requested", send a
  PushNotification, and carry on if the step can pass without it. If a hook blocks you, don't retry in another form.
- **Secrets:** never read, print or write `.env` files. Steps 7–8 need `APP_URL` and `BETTER_AUTH_SECRET` in the root
  `.env`. If they're missing, that's a stop.

## Stop and ask

Stop on any of these. Comment on the step issue: what happened, what you tried, the options and your recommendation.
Add a "Blocked" entry to docs/STATUS.md (in the open step PR, or else as a comment on #28). Send a PushNotification,
then end the session. Steps are sequential, so nothing else is unblocked.

1. Planned: the step 7 design (below).
2. A package the rules above don't cover.
3. A test would be deleted, skipped or loosened without authority.
4. An ADR conflicts with the code or with how a library really behaves, or a choice with lasting effect isn't settled
   by the issue or an ADR.
5. Secrets, `.env`, accounts, money, or deleting data in the dev database.
6. The reviewer finds a high-severity problem you can't fix within the step, or the same CI failure recurs 3 times.
7. Auto mode pauses, or a guard hook blocks something the step can't do without.

## The step 7 design stop (end of session A)

On branch `feat/m4-7-contract-design`, draft in `shared/`:

- the endpoint contract shape (method, path, auth, request and response schemas) for today's endpoints;
- the sync wire format of ADR 0020: the HLC string format, the change shape, cursor type, pull paging, batching under
  the JSON size limit, and the `userId` type;
- an addendum to ADR 0023 and ADR 0020 that explains them.

Open it as a draft PR into `m4`, comment on #93 with a short summary and the open questions, send a PushNotification,
and stop. Session B starts from the user's answer on #93.

## Usage limits

The run is launched with `CLAUDE_CODE_RETRY_WATCHDOG=1`, so a request that hits the session or weekly limit waits for
the reset and then continues. After any long pause, do the "Start or resume" checks: subagent requests may have failed
instead of waiting. Record in STATUS how the first reset went.

## End of M4 (session B, after step 12)

1. Run the reviewer (`xhigh`) on `git diff main...m4` as a whole. Fix what it finds through step PRs.
2. Open the PR `m4` → `main`, titled "M4: migration (steps 1–12)". The body lists:
   - the step PRs;
   - `Closes` for #87–#98, every M4 bug and security issue (#32–#44, #46, #54, #65, #66) and any M4 follow-ups;
   - the done condition from ROADMAP.md, checked item by item with its evidence;
   - the guardrail diffs still open on the tracking issue;
   - the final review.

   Note for the user: allow rebase-merge for this one merge, so main keeps one commit per step.

3. Send a PushNotification. The user merges it, runs `/doctor prompt-audit`, and runs
   `node .claude/hooks/install-user-guards.mjs --uninstall`.
