# 0013. Start fresh: no data migration

- Date: 2026-12-02
- Status: Accepted

## Context
The 2020 database held test data only. There were no real users.

## Decision
Start fresh. No data is migrated from the old database, and old data formats can be dropped freely.

## Consequences
- M4 can redesign the data model without a migration script, for example storing program fields and log entries as
  structured records instead of JSON strings.
- In M0 the old database is deleted, or its password is changed.
