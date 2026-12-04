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
| Subagents | Broad reading or research that only needs a summary | Each starts cold; cheap on haiku/sonnet | Pick the model every time; cap summary length. A usage limit can stop a background agent mid-task; resume it with SendMessage, and its work is kept (M3). Research briefs built from search snippets need a check against primary sources before an ADR relies on them (M3) |
| Worktrees | 2–3 independent tracks in parallel on this machine | About one session per track | `npm ci` per worktree, port clashes (set `PORT`), merge conflicts. `git worktree remove --force` can leave files behind on Windows, and a safety check stops Claude deleting a folder directly under `C:/`, so the user deletes it (M3). Since 2026-12-04 worktrees go only in the project's parent folder, never under `C:/` |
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
- **M3: Stack decisions, made together**, closed 2026-12-03
  ([plan](ROADMAP-ARCHIVE.md#m3-stack-decisions-made-together)). ADRs 0016–0027.

## M4: Migration (outline)
Follow the M3 ADRs, in small PRs, keeping M2's tests green at every step. Scope:
- Security fixes and known bugs.
- A structured data model, replacing the JSON-string fields.
- Removing dead code: Heroku scripts, the `config` package, enzyme, the service worker file.

Design tokens moved to M4b ([ADR 0027](decisions/0027-styling-plain-css-tokens-after-m4.md)).

The ordered steps are issues #87–#98, listed in epic #28. They were agreed with the user in M3. Every open M4 issue is
mapped to the step that closes it.

**Done when:**
1. #87–#98 are merged into `m4`, the epic is ticked, and the user has merged `m4` → `main` with CI green on `main`.
2. On `main`, one root `npm ci`, then `npm run typecheck` (strict, `allowJs` off, every workspace), `npm run lint`,
   `npm test`, `npm run client-build` and `npm run test:e2e` pass, locally and in CI.
3. Every M4 bug and security issue (#32–#44, #46, #54, #65, #66) is closed with a pinning test or a retirement note.
   No expected-fail test remains except the axe colour-contrast ones labelled for M4b.
4. `node scripts/smoke.mjs` passes against `npm run dev` on the new auth and sync.
5. No `.js`/`.jsx` in `client/src`; the route inventory lists only the new endpoints; lint forbids a non-literal
   `RegExp`.
6. `npm audit --omit=dev --audit-level=high` reports nothing, or each remaining finding has an issue saying why.

**Mode** ([ADR 0028](decisions/0028-m4-integration-branch.md)):
- An unattended run in auto mode. Step PRs go into the integration branch `m4`, and Claude merges each one when
  `ci-pass` is green, the reviewer agent approves, and no guardrail file changed.
- The user merges `m4` → `main` once, at the end.
- Steps run sequentially, in two sessions: steps 1–6, then 7–12. Between them sits one planned stop, where the user
  approves the step 7 contract shape and the sync wire format.
- Runbook: the `m4-run` skill. Subagents:
  - migrator (Sonnet) for upgrades;
  - test-writer (Sonnet) for tests;
  - reviewer (Opus) on every step PR.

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
- Done early (before M4): the `e2e` job runs in Playwright's container image, so apt no longer stalls it, and docs-only
  PRs skip the heavy jobs (`chore/ci-e2e-container`).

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
