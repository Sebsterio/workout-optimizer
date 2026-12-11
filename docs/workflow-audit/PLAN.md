# Workflow and docs overhaul: plan

> **Resume here:** progress and handoff notes live on
> [#185](https://github.com/Sebsterio/workout-optimizer/issues/185). Don't tick the boxes in this file. Start the next
> unticked phase there. Each phase's "Confirm with me" holds its only open points; everything else is settled in
> [REQUIREMENTS.md](REQUIREMENTS.md).

The yardstick is [REQUIREMENTS.md](REQUIREMENTS.md): the four goals are **G1** complexity, **G2** maintenance, **G3**
long-task convenience and **G4** tokens. Every change carries an "Effect" line against them. The phases put removals and
simplifications first. Each one fits one fresh session and one PR. Every PR touches `.claude/**`, `.github/**` or
`CLAUDE.md`, so the user merges it (today's rule, which stays for these paths).

**Net effect, all phases:** 8 fewer files (11 deleted, 3 added; the hook test file is renamed), 3 hook registrations become 1, 1 ruleset less,
about 4 fewer per-step sync points (STATUS, LOG, archive, epic and tracking issue), and CLAUDE.md drops from 3.4k to at
most 2.5k startup tokens.

## Phase 1: remove the run machinery and consolidate the hooks

**Goal:** no installer, marker or user-settings writes; one guard hook that enforces the D7 merge rule and causes fewer
false blocks.
**Confirm with me:** should the guard keep blocking shell commands that name a `.env` file? It's the source of the
false blocks on read-only greps. The `Read` deny rules stay either way. My recommendation: keep it, but only for
commands that would read or print a `.env` file (`cat`, `type`, `Get-Content`, `less`, `more`, `head`, `tail`,
`source`), not search patterns.

- [ ] Local cleanup first (D5, approved): `git worktree remove ../wo-m4a-162` then `git worktree prune`; delete
      `~/.claude/projects/C--Users-sebst-Dev-PROJECTS-wo-m4a-162/`, `~/.claude/settings.json.bak-m4` and
      `.bak-run`, and the `~/.claude/plans/*.md` files older than this overhaul (keep the active one).
      *Effect: G1 −2 backups and a stale worktree; no repo change.*
- [ ] Delete `.claude/hooks/run.mjs`, `.claude/hooks/session-pointer.mjs`, `.claude/skills/milestone-run/` (SKILL.md and
      subagents.md) and `docs/milestone-runs.md`. Move the two prompt patterns still worth keeping from `subagents.md`
      into `reviewer.md` / `test-writer.md`.
      *Effect: G1 −5 files; G2 no installer or restore state to keep in step; G3 no setup or teardown.*
- [ ] Merge `guard-push.mjs`, `guard-merge.mjs`, `guard-edit.mjs` and `lib.mjs` into one `.claude/hooks/guard.mjs`, and
      `guards.test.mjs` into `guard.test.mjs`. Remove the marker, `activeRun` and `isPlanFile` logic. Merge rule: allow
      `gh pr merge --squash --match-head-commit <sha>` into `main` when `ci-pass` is green and no changed file is under
      `.claude/**` or `.github/**`, is any `CLAUDE.md`, or is under `docs/spec/**` or `docs/decisions/**`. Keep the
      blocks on force-push, push to `main`, and admin, ruleset and secret commands.
      *Effect: G1 −3 files; G3 fewer false blocks and app-code PRs merge without you.*
- [ ] `.claude/settings.json`: one `PreToolUse` registration for `guard.mjs`; delete the `SessionStart` entry and the
      `run/` push deny. *Effect: G1 3 registrations become 1; G4 no session-start output.*
- [ ] `.github/workflows/ci.yml` `hooks` job: run `guard.test.mjs`, and fail when it's missing (C6).
      *Effect: closes a silent-pass hole at no cost.*
- [ ] Delete `.github/rulesets/m4.json`. *Effect: G1 −1 file (git history keeps it).*
- [ ] ADRs: mark 0028 and 0030 superseded with a short note, and amend 0011 to the D7 merge rule. Update the index.
      CLAUDE.md "Autonomy": state the D7 rule and drop the milestone-run line.
      *Effect: G2 text and guard change together, so they can't disagree (fixes P2).*

**Acceptance:** `node --test .claude/hooks/guard.test.mjs` passes, with cases for an app-code PR (allowed), a
`docs/spec` PR and a `.claude` PR (blocked), force-push and push to `main` (blocked), and `grep -rn "\.env" server`
(allowed). `grep -rln "milestone-run\|run\.mjs\|session-pointer"` finds hits only in LOG.md, ROADMAP-ARCHIVE.md and the
superseded ADRs. `~/.claude/settings.json` is byte-identical before and after a session in the repo. CI is green.

## Phase 2: slim the docs (D10)

**Goal:** no per-step doc upkeep; a smaller CLAUDE.md.
**Confirm with me:** nothing open.

- [ ] STATUS.md becomes a pointer of 10 lines or fewer: the current milestone, its epic, a link to the open
      `needs-decision` issues, and where history lives. It changes only per milestone. Create the `needs-decision` label
      and apply it to the open-decision issues (today #176, #178, #180).
      *Effect: G2 −1 sync point per step; G4 smaller startup read.*
- [ ] Freeze LOG.md and ROADMAP-ARCHIVE.md: a top line saying "History only, no new entries; closed milestones live in
      their epic". *Effect: G2 −2 sync points; G4 never read at startup.*
- [ ] ROADMAP.md: drop the done-condition preamble (STATUS rewrite, LOG entries, archive move, the user-run prompt
      audit) and rewrite "Execution modes" without milestone runs. *Effect: G2 −4 milestone-close chores.*
- [ ] CLAUDE.md: trim "Start every session" (STATUS pointer, then the epic), "Standing rules" (no STATUS or LOG upkeep),
      "Where knowledge goes" (one line, pointing to ADR 0015), and "Environment". Move rarely needed detail into
      path-scoped places: test commands to `.claude/rules/tests.md`; e2e details to `test/e2e/CLAUDE.md`; `.env` variable
      names to a new `.claude/rules/server.md` (`paths: server/**`). Target: ≤ 2.5k tokens.
      *Effect: G4 about −0.9k startup tokens; G1 +1 rule file, loaded only for server work.*
- [ ] ADR 0015: a short amendment for live state on GitHub, frozen history files and lessons going where they affect
      decisions. *Effect: G2 one source for the policy.*

**Acceptance:** `/context` in a fresh session shows CLAUDE.md ≤ 2.5k tokens. A headless cold start
(`claude -p "From the checkout and GitHub only: current milestone, next step, open decisions?"`) answers correctly. No
instruction file still requires a STATUS, LOG or archive update.

## Phase 3: align the instructions and the agents

**Goal:** one answer per policy, across files; fewer agent files and no copied blocks.
**Confirm with me:** nothing open.

- [ ] CLAUDE.md:12: replace "When it is silent, ask the user" with the D8 rule (a provisional choice, flagged on the
      issue and the PR; stop only for money, secrets, data loss, permissions or anything irreversible).
      *Effect: G3 fewer stops.*
- [ ] Make `.claude/rules/dependencies.md` the only dependency rule, worded per REQUIREMENTS.md, with CLAUDE.md pointing
      to it. Remove the copy in `test-writer.md` (fixes P1). *Effect: G2 four versions become one.*
- [ ] Fold `scout.md` into `explorer.md`: one discovery agent, Sonnet by default, the caller passes `model: haiku` for
      plain lookups. Delete `scout.md` and update CLAUDE.md "Subagents". *Effect: G1 −1 file; G4 about −40 startup
      tokens.*
- [ ] Delete the copied "Rules" block from every agent; subagents load CLAUDE.md anyway.
      *Effect: G2 −4 duplicated blocks to keep in step.*
- [ ] `test-writer.md`: a test title cites a spec ID, or else the issue or ADR (out-of-spec areas such as accounts, and
      provisional choices). Drop "stop and ask". `reviewer.md`: diff against the PR's base (`gh pr diff`) and name the
      reviewed head SHA in the verdict. *Effect: G3 fewer stops; fixes C5's wrong diff base.*
- [ ] Remove history tags (P6), keeping each rule's reason.
- [ ] CLAUDE.md "Suggest tools…": add D9 (Claude may suggest enabling the Artifact tool, connectors or an external skill,
      with reason and cost, but never enables them itself).

**Acceptance:** a grep for `approv`, `silent` and `install` across CLAUDE.md, `.claude/` and `docs/decisions/` shows one
source per rule, plus pointers. `/context` lists 4 custom agents.

## Phase 4: the long-task procedure

**Goal:** easy resume and a clear view of progress for multi-hour work, with nothing to set up.
**Confirm with me:** D6, if M4b has been planned by then (step PRs into `main`, or a task branch with a final PR).
Otherwise write the skill branch-agnostic and leave D6 deferred.

- [ ] Add `.claude/skills/long-task/SKILL.md` (about 30 lines). It covers: the task issue as a checklist; a handoff
      comment at each pause, compaction or usage limit; resume with "continue #N"; provisional choices recorded on the
      issue; continuing with independent work past a block; a push notification when blocked or done; the stop list.
      `autoContinueAtUsageLimit` is already on in user settings.
      *Effect: G1 +1 file, replacing 3 deleted in Phase 1 (net −2); G3 the core convenience gain; G4 it loads only when
      invoked.*
- [ ] Point CLAUDE.md's one "long tasks" line at the skill.

**Acceptance:** a fresh headless session, given the skill and a sample task issue with a handoff comment, names the next
safe action and the stop conditions correctly. The skill writes nothing outside the checkout and GitHub.

## Phase 5: CI fix, GitHub settings, prompt audit

**Goal:** close the remaining defects and lock in the settings, then verify the whole overhaul.
**Confirm with me:** whether you apply the GitHub settings yourself or authorize me to run the listed commands once (the
guard blocks them by default).

- [ ] `ci.yml` `test-guard`: join the added lines before matching, so a formatted multiline `it.fails(\n "#12: …"`
      passes while an unlinked one fails. Keep it inline in the workflow, with no new script (C6).
      *Effect: G3 no more title-shortening churn; G1 no new file.*
- [ ] GitHub settings (D2/D4): bind `ci-pass` to GitHub Actions in the `main` ruleset; set the workflow token to
      read-only and turn off PR approval by Actions; delete the `run/**` ruleset.
      *Effect: G1 −1 ruleset; the check can't be faked.*
- [ ] Run `claude -p "/doctor prompt-audit"` on the changed instructions, and fix its findings in a docs PR.

**Acceptance:** a throwaway PR with a multiline `it.fails` gets a green `test-guard`, and an unlinked one turns it red.
`gh api repos/Sebsterio/workout-optimizer/rulesets` lists only `main`. `actions/permissions/workflow` reads
`read`/`false`. The prompt audit reports no contradictions.

## Deferred (decided in REQUIREMENTS.md)

- **D3, release:** at M5. Before hosting, resolve ADR 0010's deploy-on-merge against autonomous merges; the options are
  in REQUIREMENTS.md.
- **D6, multi-step branch shape:** at M4b planning (Phase 4's confirm step) or M5.
- **Remote branches** `m4`, `run/m4a`, `test/ci-canary`: delete after a release.

## Considered, not doing

| Change | Why not |
| --- | --- |
| A second GitHub account or App (C1) | Adds an account, token custody and a second Windows user for a solo project; the light guard is accepted |
| CODEOWNERS and code-owner review (R13) | Can't be enforced when one login writes and approves |
| A new authority ADR (0033), an identity ADR (0034), a run-workflow ADR (0035) | Amending 0011, 0015 and 0030 says the same with no new files |
| Checkpoint refs, candidate branches, an immutable plan-file workflow (C5, C4) | Machinery for an isolation need the requirements don't have; D6 may revisit branch shape |
| Strict up-to-date checks (D2) | A CI rerun every time `main` moves; the push run on `main` catches breakage |
| Provisional-choice labels (D8) | The issue and PR flag is enough |
| Tag or release rulesets (R12) | Belongs with D3 at M5 |
| An AST-based `scripts/test-guard.mjs` | Joining lines inline fixes the false positive without a new file |
| Explorer effort trial (P5), context and launch-profile studies (C8, R7) | Measurement work with no reported pain; Artifact and connectors stay off (D9) |
| Merge queue (R10), supervisor agent, hosted coding agent, disposable governance repo | Not needed at this scale (the Codex audit deferred them too) |
| Splitting LOG.md, consolidating ADRs | They cost nothing unopened; frozen instead |

## Appendix: verdicts on the audit findings

Validated 2026-12-11 against `a16287d`, live GitHub settings, Claude Code 2.1.346 and code.claude.com/docs. C1–C8 come
from the Codex audit's findings, R1–R15 from its recommendations, P1–P6 from the `/doctor prompt-audit` run (both audits
were deleted after validation). A verdict says whether the problem is real; what to
do about it is decided above.

| ID | Finding (short) | Verdict | Evidence |
| --- | --- | --- | --- |
| C1 | Agent and owner share one admin credential; 0 required approvals | CONFIRMED | `permissions.admin: true`; both rulesets `required_approving_review_count: 0`; ADR 0011:7; no Bash sandbox on native Windows (sandboxing.md) |
| C2 | Deploy-on-merge conflicts with autonomous merges | CONFIRMED | ADR 0010:14; ROADMAP M5 "Done when"; 0 environments, 0 deployments |
| C3 | Run installer couples Git, filesystem and user settings; the human applies diffs | CONFIRMED | `run.mjs:6-11,86-105`; `SKILL.md:62-64` |
| C4 | Issue outranks spec; agents edit the epic; spec/ADR edits self-mergeable | CONFIRMED | `SKILL.md:10,49`; `guard-merge.mjs:28-38`; CLAUDE.md:29 |
| C5 | CI and review don't pin the integrated revision | CONFIRMED | `strict_required_status_checks_policy: false`; `reviewer.md:10` uses `main...HEAD` |
| C6 | Line-based `.fails(` rule; spec ID required for every test; hook job passes with no tests | CONFIRMED | `ci.yml:257,282`; `test-writer.md:19-20` vs `docs/spec/README.md:14` |
| C7 | Live state mirrored across STATUS, epic, labels and PRs | PARTIAL | The mirroring is real (`SKILL.md:49-50`, ROADMAP.md:6-12); STATUS is currently accurate |
| C8 | Context settings cost features; prompt audit required every milestone | CONFIRMED | `.claude/settings.json:3-4`; ROADMAP.md:6-7 |
| R1 | `ci-pass` not bound to a provider | CONFIRMED | Ruleset check `{context: "ci-pass"}`, no `integration_id` |
| R2 | Broad default Actions token | CONFIRMED | `default_workflow_permissions: write`, `can_approve_pull_request_reviews: true` |
| R3 | Ruleset export is historical | CONFIRMED | `.github/rulesets/m4.json` targets `m4`; live rulesets 28653608 and 28814494 |
| R4 | Completed milestones still open | CONFIRMED | M0–M3 open with 0 open issues |
| R5 | Scout and explorer overlap | PARTIAL | Same tools; different models; rarely used (2 and 4 PRs) |
| R6 | "Read-only" agents have Bash | CONFIRMED | explorer, scout, reviewer; sub-agents.md: `tools` restricts tools, not commands |
| R7 | Restrictive Artifact/connector settings can't be re-enabled | CONFIRMED | settings.md#exceptions-to-managed-settings-precedence |
| R8 | Milestone close forces STATUS, LOG and archive updates | CONFIRMED | ROADMAP.md:6-12 |
| R9 | Prompt audit can run headless | CONFIRMED | Needs ≥ 2.1.283 (2.1.346 installed); headless.md |
| R10 | Merge queue unavailable | PARTIAL | Not verified; irrelevant |
| R11 | Two copies of the guards registered during a run | CONFIRMED | `run.mjs:7-8`; hooks.md: all scopes run |
| R12 | "Release" scope unclear (GitHub Releases) | CONFIRMED | Open question in the Codex audit; deferred with D3 |
| R13 | No CODEOWNERS | CONFIRMED | None in root, `.github/` or `docs/` |
| R14 | Guard blocked the runbook's status command | ALREADY DONE | #174; #170 closed |
| R15 | Preserve the active M4a run | ALREADY DONE | #182 and #183 merged |
| P1 | Package-approval rule differs between files | CONFIRMED | CLAUDE.md:23-24 vs `dependencies.md:12-13`, `SKILL.md:57-58`, `test-writer.md` |
| P2 | Self-merge text allows devDependency bumps; the guard blocks them | CONFIRMED | CLAUDE.md:29-30 vs `guard-merge.mjs:28-38` |
| P3 | "Delegate the bulk work" is a blanket mandate | CONFIRMED | `SKILL.md:30-31`; removed with the skill |
| P4 | Skill guardrail list narrower than the hook's | CONFIRMED | `SKILL.md:62` vs `lib.mjs:201-204`; removed with the skill |
| P5 | Explorer `effort: low` may be too low | PARTIAL | Field confirmed; effect unmeasured |
| P6 | Milestone and issue tags in instructions | CONFIRMED | `reviewer.md:26`, `subagents.md:13,21`, `dependencies.md:11`, `test/api/CLAUDE.md:7` |
