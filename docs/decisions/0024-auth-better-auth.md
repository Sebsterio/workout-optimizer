# 0024. Auth: Better Auth with cookie sessions, and password reset by email

- Date: 2026-12-03
- Status: Accepted

## Context
Today's auth (M2 survey and issues):
- JWTs never expire. They're sent in an `x-auth-token` header and kept in localStorage, where any injected script can
  read them.
- Passwords use bcryptjs with 10 rounds.
- There's no rate limiting (#36), and login reveals whether an account exists (#37).
- Deleting an account leaves its data behind (#39).
- There's no password reset.

PRODUCT.md sets a security baseline (tokens expire, login and registration are rate-limited) and GDPR basics. Local
mode needs no account at all.

Facts checked on 2026-12-03:
- **Better Auth 1.7.29** (MIT). Auth.js joined Better Auth in September 2025
  ([blog](https://better-auth.com/blog/authjs-joins-better-auth)). Lucia is deprecated; its last release was in
  October 2024.
  - **Express:** the handler mounts before `express.json()`, at `/api/auth/{*any}` on Express 5
    ([docs](https://better-auth.com/docs/integrations/express)).
  - **Passwords** are hashed with scrypt by default, which Node supports natively. Argon2id can be plugged in through
    a documented hash and verify hook ([docs](https://better-auth.com/docs/authentication/email-password)).
  - **Rate limits** are per IP; sign-in allows 3 requests per 10 s. The counters can be stored in memory, in the
    database or in secondary storage ([docs](https://better-auth.com/docs/concepts/rate-limit)).
  - **`deleteUser`** is off by default. Its `beforeDelete` hook can clean up data or abort the deletion
    ([docs](https://better-auth.com/docs/concepts/users-accounts)).
  - **Its MongoDB adapter** uses transactions. Its `migrate` command reportedly supports only the Kysely adapter
    (research brief, not checked).
- **Resend's free tier**, one candidate email provider: 100 emails a day and 3,000 a month (research brief; check
  in M5).

Options considered:
- Better Auth;
- our own sessions with Argon2id and express-rate-limit, about 200 lines to own;
- hardened JWTs with refresh tokens, rotation and revocation, which have more moving parts than sessions for a
  same-origin app.

## Decision
- **Library:** Better Auth with email and password, mounted at `/api/auth/{*any}` before `express.json()`.
- **Sessions** live in MongoDB, through Better Auth's MongoDB adapter.
  - The cookie is httpOnly, Secure and `SameSite=Lax`, on the app's own origin.
  - Sessions expire and refresh while in use. M4 sets the exact durations.
  - Better Auth's origin check allows only the app's origin.
- **Passwords:** Better Auth's default, scrypt.
- **Rate limits:** Better Auth's built-in limiter, with **database storage**, so the limits hold across Cloud Run
  instances and restarts. Client IPs come from `X-Forwarded-For` (`trust proxy`, [0023](0023-express-5-zod-contract.md)).
- **Password reset by email in v1**, through Better Auth's reset flow and a free email provider. There's no email
  verification at sign-up.
- **Account deletion** is turned on and asks for the password. `beforeDelete` removes the user's data from every
  collection in one transaction ([0021](0021-database-mongodb.md)).
- **The user record** is Better Auth's (name and email), with one additional field reserved for a plan or
  entitlements. It isn't built.
- **Gating.** The feature check `can(user, feature)` (PRODUCT.md) sits beside the session middleware on the server.
  M6 builds it.
- **On the client,** the session comes from Better Auth's session endpoint through TanStack Query. Local mode works
  without one.

## Consequences
- **Removed:** `jsonwebtoken`, `bcryptjs`, the `x-auth-token` header, the custom auth middleware and routes, and the
  token in client storage.
- **Fixed:** #36's token and rate-limit parts, #37 for sign-in and password reset, and #39.
- **Account enumeration.** Sign-up with an email that's already taken can only be answered without revealing that
  through email verification, which v1 doesn't have. So sign-up is the one exception to PRODUCT.md's "never reveal
  which accounts exist", softened by the rate limits. The close-out updates PRODUCT.md to match.
- **New packages,** named for M4: `better-auth` and its MongoDB adapter (M4 confirms the package name).
- **To verify in M4:**
  - that Better Auth creates its MongoDB collections without `migrate`;
  - that rate-limit database storage works on MongoDB.
- **An external account.** The email provider needs one, which the user creates and approves in M5 or M6
  ([0006](0006-budget-free-tiers.md)). Until then, the reset email is logged in dev and in tests.
- **Version risk.** Better Auth is young and fast-moving: the lockfile pins it, and the auth setup lives in one
  server module, so swapping it later stays local.
