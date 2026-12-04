// An in-memory IndexedDB (fake-indexeddb) for Dexie. Its own setup file, and the first one, so it is in place before
// any module that opens a database is imported (the import sorter would move the import below Dexie's inside setup.js).
import "fake-indexeddb/auto";
