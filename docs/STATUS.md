# Status

Last updated: 2026-12-03

## Current state
- **Milestone:** M0 done (2026-12-03). M1 not started; it waits for the user's go-ahead.
- **Build:** dependencies aren't installed, and the build is expected to fail: Create React App 5, React 16 and
  Mongoose 5 on Node 26.14. There are no working tests.
- **Repo:**
  - Public on GitHub, MIT license. Default branch is `main` (renamed from `master`).
  - Tags on the remote: `archive/theme-js-2024` (520de02), `archive/glass-ui-2024` (b87cd1e), `legacy-2020` (98af34e).
- **Secrets:** no live credentials in history. The old `config/default.json` in commit 951ac44 was treated as exposed;
  `JWT_SECRET` is rotated and the old database deleted or re-passworded
  ([ADR 0012](decisions/0012-repo-housekeeping-and-secrets.md)).
- **Local environment:** the root `.env` holds `MONGO_URI` and `JWT_SECRET`; `client/.env` holds `ESLINT_USE_FLAT_CONFIG`.
  Values were not read. The user created a new dev database in #13; M1 step 1 confirms that `MONGO_URI` connects to it.

## Next step
M1: install, build and run locally
([milestone](https://github.com/Sebsterio/workout-optimizer/milestone/2), [ROADMAP.md](ROADMAP.md#m1-install-build-and-run-locally-no-optional-upgrades)).
Start only when the user says so.

## Known issues
Tracked on GitHub: [bugs](https://github.com/Sebsterio/workout-optimizer/issues?q=is%3Aopen+label%3Abug) and
[security](https://github.com/Sebsterio/workout-optimizer/issues?q=is%3Aopen+label%3Asecurity) issues. Security issues
must be fixed before any public deploy.

## Log
- 2026-12-02: Discovery.
  - Surveyed the code with 3 Sonnet subagents and mined git history in one pass.
  - Interviewed the user over 4 rounds.
  - Wrote CLAUDE.md, PRODUCT.md, ROADMAP.md, this file and ADRs 0001–0015.
- 2026-12-03: M0 started.
  - Upgraded gh 2.2.0 → 2.106.0 (`winget upgrade --id GitHub.cli`), moved up from task 8 with the user's approval.
  - Pushed `chore/discovery` and opened the discovery PR.
  - Housekeeping: pushed the 2 archive tags and `legacy-2020`; deleted `refactor-design-system`, `temp/styles`,
    `setup-agents` and the 3 `dependabot/*` branches; renamed `master` to `main`.
  - `gh auth setup-git`: the stale HTTPS credential failed pushes; gh is now Git's credential helper.
  - Local gitleaks 8.30.1 scan of all 232 commits: no leaks, so no `.gitleaksignore` is needed.
  - Guardrails PR: CI (gitleaks + `ci-pass`), `.env.example` files, `.gitignore`, `.claude/` settings, push-guard hook
    and 5 subagents, PR template. Hook tested with 21 sample commands.
  - Repo settings: squash merge only, auto-delete head branches, secret scanning and push protection on, Dependabot
    alerts on, Dependabot security-update PRs off.
  - Ruleset `main` (id 28653608) on the default branch: PR required (0 approvals, squash only), `ci-pass` required,
    no deletion, no force-push, linear history, no bypass.
  - Closed Dependabot PRs #6–#11 (node-forge, minimatch, express/path-to-regexp, ws, proxy-addr, compression); to be
    tracked in an M4 issue.
  - Guardrails PR #12 merged through the new ruleset.
  - Created labels (`security`, `chore`, `epic`), milestones M0–M7 and 34 issues (#13–#46): M0 3, M1 7, M2 5,
    one epic each for M3–M7, 8 security, 6 bugs, 1 deferred-dependencies. Moved Known issues to GitHub.
- 2026-12-03: M0 closed.
  - #13 (user): `JWT_SECRET` rotated, old Atlas cluster deleted or re-passworded, dev database created.
  - #14: in a fresh session, all 5 project agents loaded with their file-set models; `git push origin HEAD:main` was
    blocked by `guard-push.mjs` at PreToolUse, before git ran.
  - #15: prompt audit done by hand (`/doctor` is a built-in only the user can run). Pruned the stale gh-path note,
    clarified the audit step, fixed `master` and pre-tag wording in PRODUCT.md, aligned M1 step 1 with the new dev DB,
    and added dated notes to ADRs 0012, 0014 and 0015.
  - M0 done checks, all pass: repo settings (`default_branch=main`, squash only, `delete_branch_on_merge=true`,
    secret scanning and push protection enabled); ruleset 28653608 active on the default branch (PR required,
    `ci-pass` required, deletion and force-push blocked, linear history, no bypass); remote heads are `main` only,
    with both archive tags and `legacy-2020`; CI green on #12 (gitleaks full history, `ci-pass`); hook verified (#14).
