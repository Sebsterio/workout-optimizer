// A fresh, empty database for every test. `db` is the module's shared instance (one "tab"); `openTab()` opens a second
// Dexie instance on the same database, which is how the tests play two browser tabs.
import { DB_NAME, db, openDatabase } from "@/data/db.ts";
import Dexie from "dexie";
import { afterEach, beforeEach } from "vitest";

type Database = ReturnType<typeof openDatabase>;
const tabs: Database[] = [];

export function openTab(): Database {
	const tab = openDatabase();
	tabs.push(tab);
	return tab;
}

export function freshDatabasePerTest(): void {
	beforeEach(async () => {
		db.close();
		await Dexie.delete(DB_NAME);
		await db.open();
	});
	afterEach(() => {
		for (const tab of tabs.splice(0)) tab.close();
	});
}
