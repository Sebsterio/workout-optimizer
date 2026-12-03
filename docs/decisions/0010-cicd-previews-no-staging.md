# 0010. CI/CD: PR checks, previews, auto-deploy, no staging

- Date: 2026-12-02
- Status: Accepted

## Context
There is one developer, and the project needs feature branches, checks on every PR, and separate preview and
production environments.

## Decision
- GitHub Actions runs checks on every PR: lint, type check, tests, a few end-to-end tests and a secret scan. One
  aggregate check, `ci-pass`, is the only required check.
- Each PR gets a preview deployment with its own throwaway database.
- Merging to `main` deploys to production.
- There is no staging environment.

## Consequences
- Checks are added step by step: the secret scan in M0, install and build in M1, tests in M2. Deployments arrive in M5.
- Preview resources must be removed when a PR closes.
- Every merge deploys, so production deploys must always be safe: database changes compatible with the previous
  version, and a health check.
