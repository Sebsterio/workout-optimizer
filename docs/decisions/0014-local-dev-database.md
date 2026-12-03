# 0014. Local dev database

- Date: 2026-12-02
- Status: Accepted

## Context
M1 needs a database so the app can run locally. The options were a free cloud dev database, MongoDB installed locally,
or Docker Desktop.

## Decision
Use a free cloud dev database.
- Reuse the old `MONGO_URI` if it still connects.
- Otherwise the user creates a free dev database by hand (the MongoDB Atlas free tier).

Note, 2026-12-03: in M0 (#13) the user deleted or re-passworded the old cluster and created a new dev database, so
the old `MONGO_URI` is no longer reused.

From M2, automated tests use an in-memory MongoDB (mongodb-memory-server).

## Consequences
- Nothing is installed locally, but local development needs an internet connection.
- Tests and cloud sessions need no secrets.
- Revisit this decision if M3 chooses a different database.
