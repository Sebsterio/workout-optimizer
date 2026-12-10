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
- **M4: Migration**, closed 2026-12-04 ([plan](ROADMAP-ARCHIVE.md#m4-migration-outline)). Epic #28, merged as
  #139.

## M4a: Spec alignment
Epic: #165. Align the app, its tests and its docs with the functional spec in [docs/spec/](spec/README.md), which is
the source of truth for behaviour. M4 flattened an entry's list of lines into one record and made Done a program param
(see LOG.md, 2026-12-05). It comes before M4b, because M4b restyles these components and needs tokens for the planned
and done states, and before M5, because real data would need migrations.

PRs, in order:
1. #158 ADR 0032, the entry model: lines with a built-in Done, a level that is planned or done, "no level" as `null`, a
   level snapshot with the level's id, empty entries never stored, and details and level as independent systems. The
   user merges it.
2. #159 The renames agreed in [general.md](spec/general.md#naming), everywhere, including the wire format and stored
   names. Mechanical (migrator); no change in behaviour.
3. #160 Acceptance tests, test-first: one per spec ID, cited in the title (`it("M-6: …")`), expected to fail
   (`it.fails("#<issue>: …")`) until the PR that builds it.
4. #161 The schema, server, sync and Dexie data layer. Closes #128.
5. #162 The Entry modal, the tracker display and Duplicate.
6. #163 The protocol editor: Add target, the target and protocol delete dialogs, and hidden targets.
7. #164 Clean-up: obsolete tests, test titles, and the docs that still describe the old model.

No data is migrated: there is no production data before M5, Dexie gets a version bump, and the dev database is
replaced.

**Done when:**
- Every spec-ID acceptance test passes, and no `it.fails` for M4a's issues is left.
- No test asserts behaviour the spec contradicts.
- The old names (`LogEntry`, `fieldId`, `isIncognito`, "Use offline", an entry's `params`) are gone from code and
  tests.
- The e2e journeys are green in CI.

**Mode:** #158 in an attended session. Then #159–#164 as a milestone run ([ADR 0030](decisions/0030-milestone-runs.md)),
with planned stops after #159 and after #161. Reviewer at `xhigh` for #159 and #161, `high` for the others.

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
- Cache headers ([ADR 0031](decisions/0031-performance-no-ssr.md)): `/assets/*` gets `public, max-age=31536000,
  immutable`; `index.html`, `manifest.json` and later `sw.js` get `no-cache`. An API test checks them.
- A warn-only bundle-size report on each PR: a small Node script (`zlib`, no new package) that reports the gzipped size
  of the initial JS.
- Measure the cold start (time to first byte from a scaled-to-zero instance) and keep server startup lean.
- Done early (before M4): the `e2e` job runs in Playwright's container image, so apt no longer stalls it, and docs-only
  PRs skip the heavy jobs (`chore/ci-e2e-container`).

**Done when:** merging to `main` deploys, every PR gets a preview URL that is cleaned up when it closes, and the bill
is $0.

**Mode:** an attended session for accounts and billing, then `/loop` for pipeline fixes.

## M6: v1 features (outline)
- Multi-device sync correctness, with conflict tests.
- Basic statistics. A chart library, if any, loads lazily with its route; aggregates are precomputed in Dexie.
- A hardened public library. Decide what saving your own public protocol should do: today it adds a second private
  row with the same name (found in M2). The list query gets a MongoDB index, `.lean()` reads and pagination.
  From the spec: More loads the next page (P-9), the preview and editor show a protocol's sources (P-14, P-12), and
  the publisher sets "Allow others to republish" (P-32). M4a stores the fields.
- An offline, installable PWA, with route-level code splitting (`React.lazy` per page; Tracker stays eager). Check
  that the precache includes the lazy chunks, and make the offline e2e test visit a lazily loaded route
  ([ADR 0031](decisions/0031-performance-no-ssr.md)).
- Password reset by email, with a free email provider that the user sets up
  ([ADR 0024](decisions/0024-auth-better-auth.md)). Account deletion moved to M4.
- A privacy policy.
- Monetization seams ([PRODUCT.md](PRODUCT.md#monetization-readiness-constraints-not-features)).

**Done when:** each feature's acceptance tests pass in CI.

**Mode:** one issue per feature, in parallel worktrees or cloud sessions, with the reviewer agent on each PR.

## M6b: Performance pass (outline)
Epic: #153. After the features and the final UI exist, so the measurements are real
([ADR 0031](decisions/0031-performance-no-ssr.md)). The numbers feed the M7 case study.
- Accessibility and performance budgets, enforced with Lighthouse CI (moved from M6) against the PR preview URL, mobile
  preset, as a `ci-pass` need. `@lhci/cli` is a new package and needs approval.
- The bundle-size report from M5 becomes a failing budget, set from the measured baseline.
- Vendor chunks (React and the router, Better Auth, Dexie, TanStack Query), so app releases don't invalidate them.
- Brotli, if the installed `compression` supports it (1.8+).
- `ETag` and a short `max-age` on the public library GETs.
- Fix what Lighthouse and the profiler flag (fonts, images, render cost).

**Done when:** the Lighthouse thresholds pass in CI on the preview URL, and the bundle budget fails the build when
exceeded.

## M7: v1 release (outline)
- Decide on a domain (needs budget approval).
- README with a demo link and screenshots.
- CHANGELOG and a v1.0.0 tag.
- A portfolio case study.

**Done when:** the public URL is live, the demo link works, and v1.0.0 is tagged.

## Later
- **M8: Theme editor and user themes.** Salvage from `archive/theme-js-2024` (see PRODUCT.md, Theming).
- **M9: Monetization.** Ads or paid sync, decided from usage data.
- **Performance, measure first:** React Compiler or list virtualisation only if profiling shows a need; real-user Web
  Vitals through the M5 error tracker if its free tier covers it; build-time prerendering of public pages only if M7
  adds a landing page (no SSR, [ADR 0031](decisions/0031-performance-no-ssr.md)).
- **Ongoing:** a weekly scheduled cloud task that produces a dependency and security digest, and Dependabot
  version updates after M4.
