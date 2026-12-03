# 0012. Repo housekeeping; rotate secrets, no history rewrite

- Date: 2026-12-02
- Status: Accepted

## Context
- The repo is already public.
- One commit (951ac44, from 2020) contained `config/default.json` with a JWT secret, possibly a placeholder value. No
  other credentials were found anywhere in history.
- Branches:
  - two "stash" branches hold the only copies of the 2024 theme work;
  - one branch is identical to `master`;
  - three Dependabot branches are stale.
- The default branch is `master`.

## Decision
- **No history rewrite.** The value has been public since 2020, and rewriting history can't make it private again.
  Rotate instead: a new JWT secret, and the old database deleted or its password changed.
- Turn on GitHub secret scanning and push protection, and add a gitleaks job to CI.
- Keep the stash branches as tags: `archive/theme-js-2024` (520de02) and `archive/glass-ui-2024` (b87cd1e).
- Delete the stale branches.
- Rename `master` to `main`.

## Consequences
- Old commit hashes stay valid, and links keep working because GitHub redirects the renamed branch.
- The gitleaks allowlist records the known finding in 951ac44. (Note, 2026-12-03: the file matched no gitleaks rule,
  so no allowlist was needed; see the comment in `.github/workflows/ci.yml`.)
- After the rename, each local clone runs `git branch -m master main` and points the branch at the new remote branch.
