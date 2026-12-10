import { pauseSync, resumeSync } from "../sync/sync-service.ts";

import { db, outboxKey } from "./db.ts";
import type { AppDatabase, RecordType } from "./db.ts";
import { setMeta } from "./meta.ts";
import { ensureStarter } from "./protocols.ts";

/** Logout and account deletion: empties every table (the node id too), then writes the starter protocol again. */
export async function clearLocalData(database: AppDatabase = db): Promise<void> {
	// A sync in flight would write the old account's data back: stop the triggers and wait for it first
	await pauseSync();
	try {
		await database.transaction("rw", database.allTables, async () => {
			for (const table of database.allTables) await table.clear();
		});
		await ensureStarter(database);
	} finally {
		resumeSync();
	}
}

/**
 * Sign-in: queues every record (tombstones too) with its own stamp, so the next sync pushes everything and the
 * server's last-write-wins merges it, and resets the cursor so the next pull starts from the beginning.
 */
export const enqueueAll = (database: AppDatabase = db): Promise<void> =>
	database.transaction("rw", database.allTables, async () => {
		for (const type of ["protocol", "entry", "settings"] as RecordType[]) {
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
	storage.removeItem("persist:protocols");
}
