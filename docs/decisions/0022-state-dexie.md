# 0022. Client state: Dexie (IndexedDB) as the store, TanStack Query for server data

- Date: 2026-12-03
- Status: Accepted

## Context
Today the client keeps everything in Redux 4 with thunks, persisted to localStorage by redux-persist:
- The prototype's Redux structure was reorganised about five times (PRODUCT.md).
- Known bugs come from keeping the in-memory copy and the persisted copy in step. For example, the `LOG_SYNCED`
  reducer drops the rest of the log state (#43).
- Two open tabs each persist the whole store, and the last one to write overwrites the other's copy.
- redux-persist's last release, 6.0.0, was in 2019.
- The sync design ([0020](0020-sync-per-record.md)) needs each record and its outbox entry written atomically.
  Persisting an in-memory store after the fact can't give that.

[ADR 0008](0008-evolve-in-place-typescript.md) kept "a global store" unless evidence showed a whole class of bugs
would go away.

Options compared on 2026-12-03:
- **Dexie as the store.**
  - Dexie 4.4 wraps IndexedDB, and `dexie-react-hooks` 4.4 provides `useLiveQuery`.
  - Since Dexie 3.2, live queries also see writes from other tabs and workers, through a BroadcastChannel
    ([docs](https://dexie.org/docs/Dexie/Dexie.on.storagemutated)).
  - TanStack Query 5.108 handles data that lives only on the server.
- **Redux Toolkit with IndexedDB persistence.**
  - RTK 2.16 slices with entity adapters, a listener that writes to IndexedDB, and RTK Query.
  - It keeps two copies in step by hand, and redux-persist has no maintained successor.

## Decision
- **IndexedDB, through Dexie 4, is the single source of truth** on the device. It holds the domain data (programs,
  log entries, settings), the sync outbox and the sync cursor.
  - Local mode uses the same database and never syncs.
- **A small data layer** in `client/src/data/` is the only code that touches Dexie:
  - read hooks per entity, built on `useLiveQuery` (for example, log entries for a date range);
  - write functions that stamp the record and write it and its outbox entry in one Dexie transaction.

  Components use only this layer.
- **The sync service** ([0020](0020-sync-per-record.md)) is a module outside React that reads the outbox and applies
  pulled records through the same layer.
- **Server-only data** goes through TanStack Query 5, which covers the public library. The auth session comes from
  Better Auth's client ([0024](0024-auth-better-auth.md)).
- **UI state stays in React state and context**: modals, alerts, the program being edited before it's saved.
  There's no global UI store.
- **Removed:** `redux`, `react-redux`, `redux-thunk`, `redux-persist`, `redux-logger`, `reselect` and `re-reselect`.
  ADR 0008's global-store shape is replaced; the evidence is above.
- **Persistent storage:** the app asks the browser for it with `navigator.storage.persist()` after the first write.

## Consequences
- **Migration order.** The React 19 step ([0018](0018-react-19.md)) moves to react-redux 9 as a stopgap, and this
  migration then removes Redux.
- **No migration of old localStorage data.** No deployment has existed since Heroku
  ([0013](0013-start-fresh-data.md)).
- **Tests.**
  - The data layer and the sync service are unit-tested against an in-memory IndexedDB.
  - Component tests combine it with MSW ([0019](0019-test-stack.md)).
  - `fake-indexeddb` is the new devDependency for this, named in its M4 issue.
- **Data loss on iOS.** Safari deletes the storage of a site that isn't installed after 7 days without use. Signed-in
  users have the server copy. For local-mode users, M6 decides on a nudge to install the app, or an export.
- **Logout** clears the Dexie database, after warning the user if the outbox isn't empty.
