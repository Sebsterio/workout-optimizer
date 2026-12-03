# Roadmap

Every milestone has a verifiable done condition and a suggested execution mode. Open milestones are outlines, to be
detailed here when each one starts. Track progress in [STATUS.md](STATUS.md).

**Every milestone's done condition also includes:**
- `/doctor prompt-audit` has been run (by the user; Claude can't invoke built-in commands) and Claude has audited the
  instructions.
- Stale or conflicting instructions are pruned from CLAUDE.md files, `.claude/rules`, skills and agents.
- docs/STATUS.md is rewritten for the new state, and docs/LOG.md has the milestone's entries.
- The milestone's detailed section moves to [ROADMAP-ARCHIVE.md](ROADMAP-ARCHIVE.md), leaving one line under "Closed
  milestones".

**Standing rule:** a minimal version bump of any dependency is pre-approved when it clears a confirmed blocker (user
decision, 2026-12-03). Log each one in LOG.md with its error. New packages still need approval.

## Execution modes
Start simple: use a single session unless a mode below clearly fits better. On Max 5x, run at most 2–3 parallel tracks,
and use Opus only for judgment.

| Mode | Fits when | Token cost | Watch |
|---|---|---|---|
| Single session | Sequential work, outward-facing steps, debugging | Baseline | Context growth: start a fresh session per milestone |
| Subagents | Broad reading or research that only needs a summary | Each starts cold; cheap on haiku/sonnet | Pick the model every time; cap summary length |
| Worktrees | 2–3 independent tracks in parallel on this machine | About one session per track | `npm ci` per worktree, port clashes (set `PORT`), merge conflicts |
| Cloud session | Long, self-contained tasks that need no local secrets | About one session; runs off your machine | No access to the local `.env` or DB; needs a setup step; results arrive as a pushed branch or PR |
| `/loop` | Polling, or iterating until checks are green | One turn per tick | Set an end condition and stop when it's met. Pays off only over several fix-and-push rounds; to just wait for CI, a background `gh pr checks --watch` is enough (M2) |
| `/batch` | One mechanical change across many files | Highest: many parallel agents | Use only once tests exist; review the PRs in small groups; check that your Claude Code version has it |
| Scheduled cloud task | Recurring jobs, such as a weekly dependency digest | Per run | Keep the output small; it never merges anything |

## Closed milestones
The detailed plans are in [ROADMAP-ARCHIVE.md](ROADMAP-ARCHIVE.md), and what happened is in [LOG.md](LOG.md).
- **M0: Safety net and guardrails**, closed 2026-12-03 ([plan](ROADMAP-ARCHIVE.md#m0-safety-net-and-guardrails)).
- **M1: Install, build and run locally**, closed 2026-12-03
  ([plan](ROADMAP-ARCHIVE.md#m1-install-build-and-run-locally-no-optional-upgrades)).
- **M2: Characterization tests**, closed 2026-12-03 ([plan](ROADMAP-ARCHIVE.md#m2-characterization-tests)).

## M3: Stack decisions, made together
Choose the stack for the migration: one ADR for each of 12 choices, decided with the user, then split M4 into ordered
issues. Governed by [ADR 0008](decisions/0008-evolve-in-place-typescript.md): a replacement must cite evidence from M2
or a spike. Epic: #27.

**Mode:** a single attended Opus session, deciding in 4 rounds.
- Research runs in the background: three `general-purpose` agents on Sonnet write briefs, and the scout (Haiku)
  looks up versions.
- Spike A (sync) is certain. Spike B (toolchain) runs only if the research flags a risk. Each runs in a throwaway
  worktree.
- The reviewer agent (Opus) checks the 12 ADRs for consistency before the M4 split.

**Rules:**
- Claude brings the research and one recommendation per ADR, and the user decides in chat.
  - The ADRs are written as Accepted, in one docs PR per round.
  - Claude merges each PR once it is green ([ADR 0011](decisions/0011-agent-autonomy.md)).
- When the evidence is close, lean to mainstream, widely known tools on current versions (user decision, 2026-12-03).
- Every replacement cites evidence: an M2 test or issue, a dated source, or a spike result. Keeping the current tool
  needs only "nothing clears the bar".
- ADRs follow the 0001–0015 format, are numbered 0016–0027 in round order, and stay short. Research evidence goes in
  the ADRs, not in separate files.
- These are folded into other ADRs, with no ADR of their own:
  - the package manager, the validation library, and lint and format: the TypeScript ADR;
  - the data model (entities that replace the JSON strings, ids, sync metadata, room for an entitlements field): the
    database ADR;
  - the API contract: the server framework ADR.
- No app code changes in M3.
  - Spikes run in worktrees at `C:/…` paths and are never pushed.
  - Each spike's packages are listed for the user's approval before it starts.
- If the database ADR changes the test or dev database, ADR 0014 is marked superseded. ADR 0009 gets a dated note if
  the database host constrains the region.
- After each round, STATUS records the current round.

1. Detail this milestone and mirror it as GitHub issues (#73–#79).
2. Research (in the background during round 1). Each brief is at most 700 words, with options tables, risks and
   dated sources:
   - R1: sync, client storage, the database and its host, the test database, data access.
   - R2: the server framework, validation and the API contract, auth, the TypeScript toolchain.
   - R3: Vite, React 19 compatibility, the router, state, PWA, design tokens.
   - The scout lists the npm version, date, licence and peer dependencies of every candidate.
3. Round 1, foundations (#73), covering four ADRs:
   - TypeScript and the monorepo layout with shared schemas;
   - Vite;
   - React 19;
   - the test stack. It records that M2 chose Vitest for the client unit tests (#45). The user may also settle
     STATUS's open test-writer flag here.
4. Round 2, data (#74), informed by spike A (#75), covering three ADRs:
   - the sync strategy;
   - the database, its free host and the data model;
   - state and data fetching.
5. Round 3, server (#76), covering two ADRs:
   - the server framework, with the API contract;
   - auth.
6. Round 4, client shape (#77), covering three ADRs:
   - the router;
   - PWA tooling;
   - the styling-token contract.
7. Split M4 (#78):
   - The reviewer agent reads ADRs 0016–0027 and PRODUCT.md and reports conflicts, which Claude fixes.
   - The user and Claude agree on the order. Each step gets one issue under the M4 milestone, with:
     - its ADR, scope, "blocked by" and done condition;
     - a suggested mode;
     - the issues it closes and the expected-fail tests it flips.
   - Every open M4 issue (#32–#38, #40–#44, #46, #54, #65, #66) is mapped to a step, or marked superseded by one.
   - Epic #28 gets the ordered checklist, and the M4 outline below links to it.
8. Close-out (#79):
   - Update the ADR index, PRODUCT.md (if intent changed), STATUS and LOG.
   - Move this section to the archive.
   - The user runs the prompt audit.

**Spike A, sync (#75):** Claude writes the spec, and a Sonnet subagent builds it in `C:/wo-spike-sync` against the
leading database's in-memory engine. It runs Vitest scenarios with two headless clients:
1. edits made offline on A, then a pull on B;
2. A and B edit different fields on the same day;
3. both edit the same field: one deterministic winner;
4. a delete against an edit;
5. a retried push is idempotent;
6. clock skew between devices.

It reports pass or fail for each scenario, the lines of code and the packages it added. If R1 finds a viable free sync
engine, the same scenarios run against it, timeboxed.

**Spike B, toolchain (only if R2 or R3 flags a risk):** in `C:/wo-spike-toolchain`:
- the current client on Vite and React 19, run against the existing unit and e2e suites;
- npm workspaces with one shared TS package, imported by both the client and the server.

**Done when:**
- ADRs 0016–0027 are Accepted and listed in the ADR index, and each replacement cites its evidence.
- `ci-pass` is green on every M3 PR.
- The M4 milestone holds the ordered step issues, every open M4 bug and security issue is mapped to one, and epic
  #28 has the checklist.
- No spike worktree or branch is left, locally or on the remote.

## M4: Migration (outline)
Follow the M3 ADRs, in small PRs, keeping M2's tests green at every step. Scope:
- Security fixes and known bugs.
- A structured data model, replacing the JSON-string fields.
- Removing dead code: Heroku scripts, the `config` package, enzyme, the service worker file.

Design tokens moved to M4b ([ADR 0027](decisions/0027-styling-plain-css-tokens-after-m4.md)).

The ordered steps are issues #87–#98, listed in epic #28. They were agreed with the user in M3. Every open M4 issue is
mapped to the step that closes it.

**Done when:** the ported tests are green, strict type checking passes, and the security issues are closed.

**Mode:** `/batch` or worktrees with the migrator agent; the reviewer agent on each PR; `/loop` for CI.

## M4b: UI and design tokens (outline)
Planned when M4 closes ([ADR 0027](decisions/0027-styling-plain-css-tokens-after-m4.md)). Epic: #85. Scope:
- The token contract as plain CSS custom properties: names, roles, and pairs such as a background with its
  on-background colour ([ADR 0003](decisions/0003-theming-tokens-first.md)).
- 2–3 preset themes, switchable at runtime, with the choice saved.
- A stylelint rule against raw colours outside the tokens.
- Moving the existing hard-coded colours into tokens, and fixing the quoted CSS variables.
- The colour-contrast failures that M4's axe scans found.
- Deciding whether SCSS stays.

**Done when:** stylelint finds no raw colours outside the tokens, the presets switch at runtime and the choice
survives a reload, and the axe contrast checks pass.

## M5: CI/CD and hosting (outline)
- A Dockerfile, deployed to Cloud Run for production ([ADR 0009](decisions/0009-hosting-cloud-run.md)).
- PR previews as tagged revisions, each with a throwaway database ([ADR 0010](decisions/0010-cicd-previews-no-staging.md)).
- GitHub Actions authenticating to Google Cloud via OIDC, with no stored keys.
- A $1 budget alert, Secret Manager, a health check, free-tier error tracking, and a backup plan.
- If `playwright install --with-deps` stalls on apt again (14 minutes on the first M2 run on `main`), run the `e2e` job
  in Playwright's container image, which has the libraries preinstalled.

**Done when:** merging to `main` deploys, every PR gets a preview URL that is cleaned up when it closes, and the bill
is $0.

**Mode:** an attended session for accounts and billing, then `/loop` for pipeline fixes.

## M6: v1 features (outline)
- Multi-device sync correctness, with conflict tests.
- Basic statistics.
- A hardened public library. Decide what saving your own public program should do: today it adds a second private
  row with the same name (found in M2).
- An offline, installable PWA.
- Password reset by email, with a free email provider that the user sets up
  ([ADR 0024](decisions/0024-auth-better-auth.md)). Account deletion moved to M4.
- A privacy policy.
- Accessibility and performance budgets, enforced with Lighthouse CI.
- Monetization seams ([PRODUCT.md](PRODUCT.md#monetization-readiness-constraints-not-features)).

**Done when:** each feature's acceptance tests pass in CI and the Lighthouse thresholds are met.

**Mode:** one issue per feature, in parallel worktrees or cloud sessions, with the reviewer agent on each PR.

## M7: v1 release (outline)
- Decide on a domain (needs budget approval).
- README with a demo link and screenshots.
- CHANGELOG and a v1.0.0 tag.
- A portfolio case study.

**Done when:** the public URL is live, the demo link works, and v1.0.0 is tagged.

## Later
- **M8: Theme editor and user themes.** Salvage from `archive/theme-js-2024` (see PRODUCT.md, Theming).
- **M9: Monetization.** Ads or paid sync, decided from usage data.
- **Ongoing:** a weekly scheduled cloud task that produces a dependency and security digest, and Dependabot
  version updates after M4.
