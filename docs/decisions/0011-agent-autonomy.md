# 0011. Agent autonomy and the low-risk merge policy

- Date: 2026-12-02
- Status: Accepted

## Context
The user wants to learn long-running agent work while keeping control of risky changes. Agents act through the user's
GitHub account, so GitHub cannot tell a merge by an agent from a merge by the user.

## Decision
Claude may do these without asking:
- create branches and worktrees, commit, push feature branches and open PRs;
- run project installs, builds and tests;
- start subagents.

Claude may merge a PR itself only when every check is green and the PR touches nothing but docs, test files, or
version bumps of existing devDependencies. The user reviews and merges everything else.

Merges stay behind a permission prompt until a hook enforces this policy.

## Consequences
- An agent can never change the guardrail files without the user's review: `.github/**`, `.claude/**`, `CLAUDE.md`
  and the rulesets.
- M0 adds a hook that blocks pushes to `main` and force-pushes.
- A later milestone can add a hook that checks which paths a PR changes before merging, which would allow low-risk
  merges with no one watching.
- Claude still asks before spending money, creating accounts, adding new tools or rewriting history.
