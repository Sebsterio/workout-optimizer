# 0006. Budget: free tiers only

- Date: 2026-12-02
- Status: Accepted

## Context
Commercial success is uncertain. Heroku is no longer an option.

## Decision
- Use free tiers only until there are enough active users. After that, the budget grows with the number of users.
- Every paid option needs the user's approval.
- Nothing is committed to MongoDB Atlas or any other vendor. Alternatives are proposed at the stage where they matter.

## Consequences
- Hosting and database choices need a usable free tier.
  - Scaling to zero is fine.
  - A cold start of 30–50 seconds is not, because clients will click the demo link.
- The free MongoDB Atlas tier has no backups, so M5 includes a backup plan.
- A domain costs about $10–15 a year and needs approval in M7.
- Set billing alerts wherever a card is on file.
