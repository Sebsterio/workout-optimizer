# 0004. Monetization deferred; v1 is free

- Date: 2026-12-02
- Status: Accepted

## Context
Once there are enough active users, the user may add ads to a free tier or charge for cloud sync. Neither is decided,
and there are no users yet.

## Decision
v1 is completely free. Monetization does not shape the design now, with one exception: avoid hard-coding anything that
would make gating a feature or adding an ad slot expensive later. See
[PRODUCT.md](../PRODUCT.md#monetization-readiness-constraints-not-features).

## Consequences
- No payment provider, plans or ads before M9.
- Checks for which features a user can access go through one place in the code.
- Sync stays behind a service boundary, and layouts leave room for new regions.
- Ads in the EU need a cookie-consent flow and changes to the privacy policy. M9 weighs that cost against paid sync.
- If payments come, prefer a merchant-of-record provider, which handles EU VAT for the seller.
