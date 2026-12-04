# 0029. Merge methods: squash by default, rebase for integration branches

- Date: 2026-12-04
- Status: Accepted
- Amends: [0011](0011-agent-autonomy.md) (how PRs into `main` are merged)

## Context
Every PR into `main` has been squash-merged, and the repo and `main`'s ruleset allowed nothing else. M4 ran on an
integration branch, `m4`, where each step landed as its own squash-merged PR ([ADR 0028](0028-m4-integration-branch.md)).
Squashing `m4` into `main` would have collapsed 16 reviewed commits into one, losing the per-step history and
`git bisect` granularity. ADR 0028 already called for a rebase-merge, and rebase was allowed for that one PR (#139).

## Decision
- The repo and `main`'s ruleset allow **squash and rebase**. Merge commits stay off, and linear history stays
  required.
- **Squash** is the default for every PR.
- **Rebase** is reserved for large PRs whose branch is itself made of reviewed, squash-merged sub-PRs, such as an
  integration branch like `m4`. Each commit on such a branch is already one reviewed change, so it keeps its own
  commit on `main`.
- Claude merges only by squash (`guard-merge.mjs`). Rebase-merges into `main` are the user's.

## Consequences
- Ordinary history on `main` stays one commit per PR. An integration branch adds one commit per sub-PR.
- Rebase-merging rewrites the branch's commit SHAs. The sub-PRs still link to their original commits on the
  integration branch.
- An integration branch must not contain merge commits, because a rebase-merge drops them. Conflicts with `main` are
  resolved with a PR into `main` or the branch, as #140 did for #139.
- CLAUDE.md's "PRs are squash-merged" lines need updating to match (diff posted on #104).
