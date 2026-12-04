import type { LogEntryData } from "@workout-optimizer/shared";
import { useLiveQuery } from "dexie-react-hooks";

import { db } from "./db.ts";
import type { AppDatabase } from "./db.ts";
import { restLookbackDays } from "./log-utils.ts";
import type { Field } from "./program-fields.ts";
import { putLogEntry, write } from "./write.ts";

/** Saves the entry of one field on one local date (`YYYY-MM-DD`); `null` deletes it. */
export const saveLogEntry = (
	date: string,
	fieldId: string,
	data: LogEntryData | null,
	database: AppDatabase = db
) => write(database, () => putLogEntry(database, date, fieldId, data));

export async function getLogEntry(
	date: string,
	fieldId: string,
	database: AppDatabase = db
): Promise<LogEntryData | undefined> {
	const row = await database.logEntries.get(`${date}:${fieldId}`);
	return row?.deleted ? undefined : row?.data;
}

/** The live entries from `fromDate` to `toDate`, both included, by date and then field. */
export async function listLogEntries(
	fromDate: string,
	toDate: string,
	database: AppDatabase = db
): Promise<LogEntryData[]> {
	const rows = await database.logEntries
		.where("date")
		.between(fromDate, toDate, true, true)
		.toArray();
	return rows
		.filter((row) => !row.deleted)
		.sort((a, b) => a.date.localeCompare(b.date) || a.fieldId.localeCompare(b.fieldId))
		.flatMap((row) => (row.data ? [row.data] : []));
}

/** The look-back for a field's rest display: the longest rest of its levels or of its entries (maxCustomRest is gone). */
export async function getRestLookback(
	field: Pick<Field, "id" | "levels">,
	database: AppDatabase = db
): Promise<number> {
	const rows = await database.logEntries.where("fieldId").equals(field.id).toArray();
	return restLookbackDays(
		field,
		rows.flatMap((row) => (!row.deleted && row.data ? [row.data] : []))
	);
}

export const useLogEntries = (fromDate: string, toDate: string) =>
	useLiveQuery(() => listLogEntries(fromDate, toDate), [fromDate, toDate]);
export const useLogEntry = (date: string, fieldId: string) =>
	useLiveQuery(() => getLogEntry(date, fieldId), [date, fieldId]);
export const useRestLookback = (field: Pick<Field, "id" | "levels">) =>
	// Keyed by the id and the level rests, not the object: callers often pass a new object on every render.
	useLiveQuery(() => getRestLookback(field), [field.id, field.levels.map((l) => l.rest).join()]);
