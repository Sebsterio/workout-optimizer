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

## M3: Stack decisions, made together (outline)
One ADR for each of these:
- TypeScript and the monorepo layout, with schemas shared between client and server
- Vite
- React 19
- the router
- state and data fetching
- the sync strategy
- the database and its free host
- the server framework
- auth
- the styling-token contract
- the test stack
- PWA tooling

Governed by [ADR 0008](decisions/0008-evolve-in-place-typescript.md).

**Done when:** the user has accepted the ADRs and M4 is split into ordered issues.

**Mode:** one Opus session for the judgment calls, with Sonnet research subagents and 1–2 spikes in throwaway worktrees.

## M4: Migration (outline)
Follow the M3 ADRs, in small PRs, keeping M2's tests green at every step. Scope:
- Security fixes and known bugs.
- A structured data model, replacing the JSON-string fields.
- Design tokens with 2–3 presets.
- Removing dead code: Heroku scripts, the `config` package, enzyme, the service worker file.

**Done when:** the ported tests are green, strict type checking passes, and the security issues are closed.

**Mode:** `/batch` or worktrees with the migrator agent; the reviewer agent on each PR; `/loop` for CI.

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
- Account deletion that removes the user's data.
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
