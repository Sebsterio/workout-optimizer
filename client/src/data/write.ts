// The write path. Every write is one read-write transaction over all tables that:
//   1. reads `meta.clock` and computes the next stamp (`nextHlc`),
//   2. writes the record with that stamp,
//   3. writes the outbox entry (replacing an older pending change of the record),
//   4. writes the new `meta.clock`.
// Stamping inside the transaction is what keeps one node's stamps increasing across browser tabs: IndexedDB runs
// overlapping read-write transactions one after the other, also across tabs, so each one reads the clock the previous
// one left. A clock held in memory per tab would hand out the same stamp twice.
import { nextHlc } from "@workout-optimizer/shared";
import type { Hlc, LogEntryData, ProgramData, SettingsData } from "@workout-optimizer/shared";

import { scheduleSync } from "../sync/sync-service.ts";

import { outboxKey } from "./db.ts";
import type { AppDatabase } from "./db.ts";
import { getMeta, nodeIn, setMeta } from "./meta.ts";

/** The next stamp; stores it as the clock. Only inside a `write` transaction. */
async function stamp(database: AppDatabase): Promise<Hlc> {
	const node = await nodeIn(database);
	const hlc = nextHlc((await getMeta("clock", database)) ?? null, node, Date.now());
	await setMeta("clock", hlc, database);
	return hlc;
}

/** Writes or (with `data` null) deletes a program record. Only inside `write`. */
export async function putProgram(database: AppDatabase, id: string, data: ProgramData | null) {
	const hlc = await stamp(database);
	await database.programs.put(
		data ? { id, hlc, deleted: false, data } : { id, hlc, deleted: true }
	);
	await database.outbox.put({ key: outboxKey("program", id), type: "program", id, hlc });
}

/** Writes the settings record. Only inside `write`. */
export async function putSettings(database: AppDatabase, data: SettingsData) {
	const hlc = await stamp(database);
	await database.settings.put({ id: "settings", hlc, deleted: false, data });
	await database.outbox.put({
		key: outboxKey("settings", "settings"),
		type: "settings",
		id: "settings",
		hlc,
	});
}

/** Writes or (with `data` null) deletes a log entry record. Only inside `write`. */
export async function putLogEntry(
	database: AppDatabase,
	date: string,
	fieldId: string,
	data: LogEntryData | null
) {
	const id = `${date}:${fieldId}`;
	const hlc = await stamp(database);
	await database.logEntries.put(
		data
			? { id, hlc, deleted: false, data, date, fieldId }
			: { id, hlc, deleted: true, date, fieldId }
	);
	await database.outbox.put({ key: outboxKey("logEntry", id), type: "logEntry", id, hlc });
}

/** Asks the browser for persistent storage once per database (the first local write); a refusal is fine. */
async function askForPersistentStorage(database: AppDatabase) {
	const storage = typeof navigator === "undefined" ? undefined : navigator.storage;
	if (typeof storage?.persist !== "function") return;
	const firstTime = await database.transaction("rw", database.meta, async () => {
		if (await getMeta("persistAsked", database)) return false;
		await setMeta("persistAsked", true, database);
		return true;
	});
	if (firstTime) await storage.persist();
}

/** Runs `fn` as one write transaction, then tells the sync service and asks for persistent storage. */
export async function write<T>(database: AppDatabase, fn: () => Promise<T>): Promise<T> {
	// `async () => fn()`, not `fn`: Dexie commits early when the scope function returns a native promise without being
	// an async function itself (PrematureCommitError), and callers pass plain arrows.
	const result = await database.transaction("rw", database.allTables, async () => fn());
	scheduleSync();
	// Best effort and not awaited: it must neither delay nor fail the write.
	void askForPersistentStorage(database).catch(() => undefined);
	return result;
}
