# 0025. Router: React Router 8 in declarative mode

- Date: 2026-12-03
- Status: Accepted

## Context
Today the client uses React Router 5 (M2 survey):
- A config array feeds a `<Switch>` of exact routes.
- When the user is neither signed in nor in local mode, the whole switch is replaced by the account page.
- It uses `withRouter`, `history.goBack()` and one relative redirect.
- `/edit-program` depends on the program being edited, which is held in Redux. Opening it with none selected crashes
  the client (#54).

Spike B showed that React Router 5 still runs on React 19 ([0018](0018-react-19.md)), so the move isn't forced.

Facts checked on 2026-12-03:
- **React Router 8.5.3** (2026-11-24) needs React 19.2.7+ and is ESM-only
  ([announcement](https://remix.run/blog/react-router-v8)). `react-router-dom` is gone: everything is imported from
  `react-router`. v7 still gets security fixes.
- **TanStack Router 1.170** offers fully typed routes, but React Router has many times its downloads. When the
  evidence is close, the tiebreak favours mainstream tools.
- **Data mode** (loaders and actions) would duplicate what Dexie's live queries and TanStack Query already do
  ([0022](0022-state-dexie.md)).

## Decision
- **React Router 8 in declarative mode**: `<BrowserRouter>` and `<Routes>`, with the route table in one module.
- **Guards are layout routes.**
  - A start guard renders its child routes once the user is signed in or has chosen local mode. Otherwise it shows
    the start page.
  - Routes that need an account, such as publishing, sit under an account guard.
- **URLs carry ids**, for example `/programs/:programId/edit`. No route depends on hidden store state, and an unknown
  id shows a not-found view.
- **Error boundaries.** Each top-level route has one, so a render error shows a recoverable message instead of a
  blank app.
- **Navigation:** `useNavigate` replaces `withRouter` and `history`, and `navigate(-1)` replaces `goBack()`.

## Consequences
- The step lands after React 19 in M4.
- **Fixed:** #54, by the id in the URL and the error boundary. #44 (relative API URLs) is fixed separately, by the
  typed `call()` with absolute paths ([0023](0023-express-5-zod-contract.md)).
- **e2e tests.** The page objects change the URLs they use. The specs stay as they are.
