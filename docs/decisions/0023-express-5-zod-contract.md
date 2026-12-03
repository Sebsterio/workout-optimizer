# 0023. Server: Express 5 with a shared Zod API contract

- Date: 2026-12-03
- Status: Accepted

## Context
The API runs on Express 4 (M2 survey and issues):
- There's no global error handler. Several async handlers have no try/catch, so one bad request can crash Node (#38).
- Errors leak internals (#37).
- CORS is open, and there's no helmet and no rate limiting (#36).
- No input is validated (#33).
- Publishing needs no login (#32), because each route adds its auth middleware by hand.

[ADR 0008](0008-evolve-in-place-typescript.md) keeps an Express-style API.

Facts checked on 2026-12-03:
- **Express 5.3.0** (2026-10-09) has been stable since 2024-10-15. Rejected promises from handlers reach the error
  handler.
  - Wildcards need names (`/{*splat}`).
  - `req.query` is a read-only getter, and `req.body` is undefined until a parser runs.
  - The combined `bodyParser()` is gone ([migration guide](https://expressjs.com/en/guide/migrating-5/)).
  - path-to-regexp had ReDoS fixes in March 2026
    ([security releases](https://expressjs.com/2026/03/30/security-releases.html)).
- **Alternatives:** Hono 4.13 (typed RPC, web-standard requests) and Fastify 5.12 (schema-first). Each would change
  every route and differs from today's middleware and tests. When the evidence is close, the tiebreak favours
  mainstream tools.
- **Contract options:**
  - shared Zod schemas with a typed fetch;
  - oRPC 1.17 (OpenAPI output);
  - tRPC 11 (procedures, no native OpenAPI);
  - ts-rest, which is stale: 3.52.1 (March 2025) supports only Zod 3;
  - Hono's RPC, which would force Hono.

## Decision
- **Express 5** on Node 26, in TypeScript ([0016](0016-typescript-workspaces-shared-schemas.md)).
- **Contract.** `shared/` declares each endpoint as `{ method, path, auth, request, response }` with Zod schemas.
  - On the server, a small `route()` helper enforces `auth`, validates params, query and body, and types the
    handler. A route can't skip validation or forget its auth check.
  - **CSRF.** For unsafe methods (POST, PUT, PATCH and DELETE), `route()` also rejects a request whose `Origin` isn't
    the app's own origin (`APP_URL`, [0024](0024-auth-better-auth.md)). SameSite cookies are the first defence, and
    this is the second.
  - **Ownership.** A handler reads the user only from the session, never from the request. Every query on user data
    is scoped to that user, and only a program's author can change its published copy.
  - **No regex from input** (PRODUCT.md). An ESLint `no-restricted-syntax` rule flags `new RegExp()` with an argument
    that isn't a literal, and Zod schemas restrict ids to a strict format.
  - On the client, a typed `call()` over `fetch` replaces axios. TanStack Query and the sync service use it. The auth
    endpoints aren't in this contract: the client reaches them through Better Auth's client
    ([0024](0024-auth-better-auth.md)).
  - OpenAPI can be generated from the schemas later if it's ever needed.
- **Errors.**
  - One error handler logs the error and returns `{ error: { code, message } }`. It never includes stack traces or
    database messages.
  - Validation failures return 400 with the paths of the failing fields.
  - Unknown `/api/*` routes return a 404 in JSON, ahead of the SPA fallback (`/{*splat}`).
- **Hardening:**
  - helmet 8, with a Content Security Policy that fits the SPA;
  - `express.json` with a body size limit;
  - `trust proxy` set to the number of proxies in front of the app on Cloud Run, not `true`. With `true`, a
    client-supplied `X-Forwarded-For` would decide the IP that rate limits use. M5 confirms the count, and a test
    sends a spoofed header.
  - No CORS middleware: the app and the API share one origin, in production and in dev through the Vite proxy.
    The `cors` package goes.
- **Logs:** pino-http writes JSON lines, which Cloud Logging parses, and replaces morgan. Passwords and session
  cookies are never logged.
- **Health:** `GET /api/health` checks the database, for Cloud Run and for M5's keep-alive.

## Consequences
- **Fixed by this step:** #33 (validation), #37 (error details), #38 (crashes), #36's CORS and headers, and #32
  (publishing becomes `auth: "required"`).
- **Removed:** `body-parser`, `cors`, `morgan` (and `axios` on the client). `config` was already in M4's scope.
- **New packages,** named for M4: `helmet`, `pino` and `pino-http`.
- **Endpoints.** The sync ([0020](0020-sync-per-record.md)) and auth ([0024](0024-auth-better-auth.md)) endpoints
  replace today's log, program and programs-list routes, and their M2 tests are retired with them. The public library
  routes keep their tests, ported to the contract.
- The M2 helper that builds the app stays the only file that knows how the app is made.
