# 0009. Hosting direction: a container on Cloud Run

- Date: 2026-12-02
- Status: Accepted as a direction. The final choice is confirmed in M5.

## Context
Heroku is gone and the budget is $0. Options compared, using 2026 prices that need checking on official pages in M5:
- **Render free tier**: sleeps after 15 minutes idle and takes 30–50 seconds to wake. Always-on costs $7 a month.
- **Railway**: the Hobby plan is $5 a month, with no real free tier.
- **Fly.io**: pay as you go, with a card required. The smallest machine is about $2 a month.
- **Cloud Run**: an always-free tier of about 2 million requests a month. It scales to zero, with cold starts of about
  1–2 seconds.
- **Static frontend plus serverless functions**: would mean restructuring the API.

## Decision
Package the app as one container and run it on Cloud Run's free tier, with a $1 budget alert. The final host is
confirmed in M5; the database is chosen in M3.

## Consequences
- This needs a Google Cloud account with billing enabled, which means a card. The user approves it and sets it up
  manually in M5.
- The container can move to any of the alternatives.
- PR previews can run as tagged revisions at no extra cost.
- There's no Docker on the local machine, so images are built in CI.
