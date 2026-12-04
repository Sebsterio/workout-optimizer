import { db, outboxKey } from "./db.ts";
import type { AppDatabase, RecordType } from "./db.ts";
import { setMeta } from "./meta.ts";
import { ensureStarter } from "./programs.ts";
import { STARTER_PROGRAM_ID, starterProgram } from "./starter-program.ts";

/** Logout and account deletion: empties every table (the node id too), then writes the starter program again. */
export async function clearLocalData(database: AppDatabase = db): Promise<void> {
	await database.transaction("rw", database.allTables, async () => {
		for (const table of database.allTables) await table.clear();
	});
	await ensureStarter(database);
}

/**
 * The device holds nothing but the starter program as written on the first start: no log entries, no other program,
 * no tombstone, the starter unchanged, the settings (if any) pointing at it.
 */
async function isPristine(database: AppDatabase): Promise<boolean> {
	if ((await database.logEntries.count()) > 0) return false;
	const programs = await database.programs.toArray();
	const [only] = programs;
	if (programs.length !== 1 || !only || only.deleted || only.id !== STARTER_PROGRAM_ID)
		return false;
	if (JSON.stringify(only.data) !== JSON.stringify(starterProgram)) return false;
	const current = (await database.settings.get("settings"))?.data?.currentProgramId;
	return current === undefined || current === STARTER_PROGRAM_ID;
}

/**
 * Sign-in on a device that was never used: removes the starter program and the settings that the first start wrote.
 * They are defaults, not choices, but they carry a newer stamp than the account's own records, so pushing them would
 * overwrite the account's current program and an edited starter. The caller writes the starter again after the first
 * sync if the account has no program (`ensureStarter`). Does nothing when the device holds anything of the user's.
 */
export const dropPristineDefaults = (database: AppDatabase = db): Promise<void> =>
	database.transaction("rw", database.allTables, async () => {
		if (!(await isPristine(database))) return;
		await database.programs.clear();
		await database.settings.clear();
		await database.outbox.clear();
	});

/**
 * Sign-in: queues every record (tombstones too) with its own stamp, so the next sync pushes everything and the
 * server's last-write-wins merges it, and resets the cursor so the next pull starts from the beginning.
 */
export const enqueueAll = (database: AppDatabase = db): Promise<void> =>
	database.transaction("rw", database.allTables, async () => {
		for (const type of ["program", "logEntry", "settings"] as RecordType[]) {
			const rows = await database.recordTables[type].toArray();
			await database.outbox.bulkPut(
				rows.map((row) => ({ key: outboxKey(type, row.id), type, id: row.id, hlc: row.hlc }))
			);
		}
		await setMeta("cursor", 0, database);
	});

/** Removes the keys the old redux-persist store left in localStorage (ADR 0013: no data migration). */
export function removeLegacyStorage(storage: Pick<Storage, "removeItem"> = localStorage): void {
	storage.removeItem("persist:root");
	storage.removeItem("persist:programs");
}
