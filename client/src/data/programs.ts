import type { ProgramData, PublicProgram } from "@workout-optimizer/shared";
import { useLiveQuery } from "dexie-react-hooks";

import { db } from "./db.ts";
import type { AppDatabase } from "./db.ts";
import { STARTER_PROGRAM_ID, starterProgram } from "./starter-program.ts";
import { putProgram, putSettings, write } from "./write.ts";

export type SavedProgram = ProgramData & { id: string };

const COPY_SUFFIX = " (copy)";

const byName = (a: SavedProgram, b: SavedProgram) => a.name.localeCompare(b.name);

/** Saved programs are the program records that aren't tombstones. Call inside a transaction or on its own. */
async function loadSaved(database: AppDatabase): Promise<SavedProgram[]> {
	const rows = await database.programs.toArray();
	return rows.flatMap((row) => (!row.deleted && row.data ? [{ id: row.id, ...row.data }] : []));
}

/** The id in the settings record; the starter's when unset. It may name a program that no longer exists. */
async function currentIdIn(database: AppDatabase): Promise<string> {
	return (await database.settings.get("settings"))?.data?.currentProgramId ?? STARTER_PROGRAM_ID;
}

/** Writes the starter program and points the settings at it, unless a program is saved. Only inside `write`. */
async function ensureStarterIn(database: AppDatabase) {
	if ((await loadSaved(database)).length > 0) return;
	// Defaults, not choices: stamped with the floor stamp so they never win over an account's own records
	await putProgram(database, STARTER_PROGRAM_ID, starterProgram, { isDefault: true });
	await putSettings(database, { currentProgramId: STARTER_PROGRAM_ID }, { isDefault: true });
}

/** First start, or after the local data was cleared: writes the starter program. Does nothing otherwise. */
export const ensureStarter = (database: AppDatabase = db) =>
	write(database, () => ensureStarterIn(database));

export const saveProgram = (id: string, data: ProgramData, database: AppDatabase = db) =>
	write(database, () => putProgram(database, id, data));

export const setCurrentProgram = (id: string, database: AppDatabase = db) =>
	write(database, () => putSettings(database, { currentProgramId: id }));

/**
 * Removes a program (a tombstone). If it was the current one, the first remaining program by name becomes current;
 * with none left, the starter program is written again. All in one transaction.
 */
export const deleteProgram = (id: string, database: AppDatabase = db) =>
	write(database, async () => {
		const wasCurrent = (await currentIdIn(database)) === id;
		await putProgram(database, id, null);
		const remaining = (await loadSaved(database)).sort(byName);
		const [first] = remaining;
		if (!first) return ensureStarterIn(database);
		if (wasCurrent) await putSettings(database, { currentProgramId: first.id });
	});

/** A copy with a new id and " (copy)" after the name. Field ids stay: same exercise, one history (ADR 0021). */
export const duplicateProgram = (id: string, database: AppDatabase = db) =>
	write(database, async () => {
		const source = await database.programs.get(id);
		if (!source?.data) throw new Error(`Program ${id} not found`);
		const copyId = crypto.randomUUID();
		// The name must stay within the schema's 100 characters
		const base = source.data.name.slice(0, 100 - COPY_SUFFIX.length);
		await putProgram(database, copyId, { ...source.data, name: base + COPY_SUFFIX });
		return copyId;
	});

/**
 * Saves a library program as the user's own, under the library copy's id, so "saved" means a record with that id
 * exists. From then on it's an ordinary program: edits change it in place.
 */
export const saveLibraryProgram = (program: PublicProgram, database: AppDatabase = db) =>
	write(database, () =>
		putProgram(database, program.id, {
			name: program.name,
			description: program.description,
			fields: program.fields,
		})
	);

/** The saved programs: the current one first, the rest by name. */
export async function listSavedPrograms(database: AppDatabase = db): Promise<SavedProgram[]> {
	const [saved, currentId] = await Promise.all([loadSaved(database), currentIdIn(database)]);
	const current = saved.find((p) => p.id === currentId);
	return current
		? [current, ...saved.filter((p) => p !== current).sort(byName)]
		: saved.sort(byName);
}

export async function getProgram(
	id: string,
	database: AppDatabase = db
): Promise<SavedProgram | undefined> {
	const row = await database.programs.get(id);
	return !row?.deleted && row?.data ? { id, ...row.data } : undefined;
}

/**
 * The program the settings name; the starter when that's unset, missing or deleted; and when the starter is gone too
 * (pulled settings can name a program this device doesn't have), the first saved program by name.
 */
export async function getCurrentProgram(
	database: AppDatabase = db
): Promise<SavedProgram | undefined> {
	return (
		(await getProgram(await currentIdIn(database), database)) ??
		(await getProgram(STARTER_PROGRAM_ID, database)) ??
		(await loadSaved(database)).sort(byName)[0]
	);
}

export const usePrograms = () => useLiveQuery(() => listSavedPrograms());
/** `undefined` while loading, `null` when there is no such program. */
export const useProgram = (id: string) =>
	useLiveQuery(async () => (await getProgram(id)) ?? null, [id]);
/** `undefined` while loading, `null` when nothing is saved. */
export const useCurrentProgram = () =>
	useLiveQuery(async () => (await getCurrentProgram()) ?? null);
