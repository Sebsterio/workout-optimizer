import type { ProtocolData, PublicProtocol } from "@workout-optimizer/shared";
import { useLiveQuery } from "dexie-react-hooks";

import { db } from "./db.ts";
import type { AppDatabase } from "./db.ts";
import { STARTER_PROTOCOL_ID, starterProtocol } from "./starter-protocol.ts";
import { putProtocol, putSettings, write } from "./write.ts";

export type SavedProtocol = ProtocolData & { id: string };

const COPY_SUFFIX = " (copy)";

const byName = (a: SavedProtocol, b: SavedProtocol) => a.name.localeCompare(b.name);

/** Saved protocols are the protocol records that aren't tombstones. Call inside a transaction or on its own. */
async function loadSaved(database: AppDatabase): Promise<SavedProtocol[]> {
	const rows = await database.protocols.toArray();
	return rows.flatMap((row) => (!row.deleted && row.data ? [{ id: row.id, ...row.data }] : []));
}

/** The id in the settings record; the starter's when unset. It may name a protocol that no longer exists. */
async function currentIdIn(database: AppDatabase): Promise<string> {
	return (await database.settings.get("settings"))?.data?.currentProtocolId ?? STARTER_PROTOCOL_ID;
}

/** Writes the starter protocol and points the settings at it, unless a protocol is saved. Only inside `write`. */
async function ensureStarterIn(database: AppDatabase) {
	if ((await loadSaved(database)).length > 0) return;
	// Defaults, not choices: stamped with the floor stamp so they never win over an account's own records
	await putProtocol(database, STARTER_PROTOCOL_ID, starterProtocol, { isDefault: true });
	await putSettings(database, { currentProtocolId: STARTER_PROTOCOL_ID }, { isDefault: true });
}

/** First start, or after the local data was cleared: writes the starter protocol. Does nothing otherwise. */
export const ensureStarter = (database: AppDatabase = db) =>
	write(database, () => ensureStarterIn(database));

export const saveProtocol = (id: string, data: ProtocolData, database: AppDatabase = db) =>
	write(database, () => putProtocol(database, id, data));

export const setCurrentProtocol = (id: string, database: AppDatabase = db) =>
	write(database, () => putSettings(database, { currentProtocolId: id }));

/**
 * Removes a protocol (a tombstone). If it was the current one, the first remaining protocol by name becomes current;
 * with none left, the starter protocol is written again. All in one transaction.
 */
export const deleteProtocol = (id: string, database: AppDatabase = db) =>
	write(database, async () => {
		const wasCurrent = (await currentIdIn(database)) === id;
		await putProtocol(database, id, null);
		const remaining = (await loadSaved(database)).sort(byName);
		const [first] = remaining;
		if (!first) return ensureStarterIn(database);
		if (wasCurrent) await putSettings(database, { currentProtocolId: first.id });
	});

/** A copy with a new id and " (copy)" after the name. Target ids stay: same exercise, one history (ADR 0021). */
export const duplicateProtocol = (id: string, database: AppDatabase = db) =>
	write(database, async () => {
		const source = await database.protocols.get(id);
		if (!source?.data) throw new Error(`Protocol ${id} not found`);
		const copyId = crypto.randomUUID();
		// The name must stay within the schema's 100 characters
		const base = source.data.name.slice(0, 100 - COPY_SUFFIX.length);
		await putProtocol(database, copyId, { ...source.data, name: base + COPY_SUFFIX });
		return copyId;
	});

/**
 * Saves a library protocol as the user's own, under the library copy's id, so "saved" means a record with that id
 * exists. From then on it's an ordinary protocol: edits change it in place.
 */
export const saveLibraryProtocol = (protocol: PublicProtocol, database: AppDatabase = db) =>
	write(database, () =>
		putProtocol(database, protocol.id, {
			name: protocol.name,
			description: protocol.description,
			targets: protocol.targets,
		})
	);

/** The saved protocols: the current one first, the rest by name. */
export async function listSavedProtocols(database: AppDatabase = db): Promise<SavedProtocol[]> {
	const [saved, currentId] = await Promise.all([loadSaved(database), currentIdIn(database)]);
	const current = saved.find((p) => p.id === currentId);
	return current
		? [current, ...saved.filter((p) => p !== current).sort(byName)]
		: saved.sort(byName);
}

export async function getProtocol(
	id: string,
	database: AppDatabase = db
): Promise<SavedProtocol | undefined> {
	const row = await database.protocols.get(id);
	return !row?.deleted && row?.data ? { id, ...row.data } : undefined;
}

/**
 * The protocol the settings name; the starter when that's unset, missing or deleted; and when the starter is gone too
 * (pulled settings can name a protocol this device doesn't have), the first saved protocol by name.
 */
export async function getCurrentProtocol(
	database: AppDatabase = db
): Promise<SavedProtocol | undefined> {
	return (
		(await getProtocol(await currentIdIn(database), database)) ??
		(await getProtocol(STARTER_PROTOCOL_ID, database)) ??
		(await loadSaved(database)).sort(byName)[0]
	);
}

export const useProtocols = () => useLiveQuery(() => listSavedProtocols());
/** `undefined` while loading, `null` when there is no such protocol. */
export const useProtocol = (id: string) =>
	useLiveQuery(async () => (await getProtocol(id)) ?? null, [id]);
/** `undefined` while loading, `null` when nothing is saved. */
export const useCurrentProtocol = () =>
	useLiveQuery(async () => (await getCurrentProtocol()) ?? null);
