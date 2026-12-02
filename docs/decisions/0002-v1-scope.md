# 0002. v1 scope

- Date: 2026-12-02
- Status: Accepted

## Context
The prototype has:
- a tracker and a program editor;
- accounts with sync, and a mode that needs no account;
- a public program library;
- a statistics page stub, and a trainer ("PT") connection stub;
- a service worker that is turned off, although the README calls the app a PWA.

## Decision
v1 includes:
- the tracker and the program editor;
- accounts with multi-device sync;
- local mode, which needs no account;
- the public program library, made secure;
- basic statistics;
- an installable PWA that works offline;
- 2–3 preset themes;
- account deletion that removes all of the user's data.

The trainer connection is deferred until after v1. Details are in [PRODUCT.md](../PRODUCT.md#v1-scope-adr-0002).

## Consequences
- Sync correctness is a v1 requirement. M2 tests pin the current behaviour, and M6 makes sync correct, with tests for
  conflicting edits.
- Statistics need log data stored as structured records, which the M4 data model provides.
- The service worker needs an update strategy, so that users don't get stuck on an old version.
- The `mentors` field and the "Connect with PT" stub can stay unused, or be removed in M4.
