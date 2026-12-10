import type { EntryData } from "@workout-optimizer/shared";
import { useLiveQuery } from "dexie-react-hooks";

import { db } from "./db.ts";
import type { AppDatabase } from "./db.ts";
import { recoveryTailDays } from "./entry-utils.ts";
import type { Target } from "./protocol-targets.ts";
import { putEntry, write } from "./write.ts";

/** Saves the entry of one target on one local date (`YYYY-MM-DD`); `null` deletes it. */
export const saveEntry = (
	date: string,
	targetId: string,
	data: EntryData | null,
	database: AppDatabase = db
) => write(database, () => putEntry(database, date, targetId, data));

export async function getEntry(
	date: string,
	targetId: string,
	database: AppDatabase = db
): Promise<EntryData | undefined> {
	const row = await database.entries.get(`${date}:${targetId}`);
	return row?.deleted ? undefined : row?.data;
}

/** The live entries from `fromDate` to `toDate`, both included, by date and then target. */
export async function listEntries(
	fromDate: string,
	toDate: string,
	database: AppDatabase = db
): Promise<EntryData[]> {
	const rows = await database.entries.where("date").between(fromDate, toDate, true, true).toArray();
	return rows
		.filter((row) => !row.deleted)
		.sort((a, b) => a.date.localeCompare(b.date) || a.targetId.localeCompare(b.targetId))
		.flatMap((row) => (row.data ? [row.data] : []));
}

/** The look-back for a target's recovery display: the longest recovery of its levels or of its entries (maxCustomRest is gone). */
export async function getRecoveryTail(
	target: Pick<Target, "id" | "levels">,
	database: AppDatabase = db
): Promise<number> {
	const rows = await database.entries.where("targetId").equals(target.id).toArray();
	return recoveryTailDays(
		target,
		rows.flatMap((row) => (!row.deleted && row.data ? [row.data] : []))
	);
}

export const useEntries = (fromDate: string, toDate: string) =>
	useLiveQuery(() => listEntries(fromDate, toDate), [fromDate, toDate]);
export const useEntry = (date: string, targetId: string) =>
	useLiveQuery(() => getEntry(date, targetId), [date, targetId]);
export const useRecoveryTail = (target: Pick<Target, "id" | "levels">) =>
	// Keyed by the id and the levels' recovery, not the object: callers often pass a new object on every render.
	useLiveQuery(
		() => getRecoveryTail(target),
		[target.id, target.levels.map((l) => l.recovery).join()]
	);
