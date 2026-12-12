import { DATA_LIMITS } from "@workout-optimizer/shared";
import type { ProtocolData, PublicProtocol } from "@workout-optimizer/shared";
import { useLiveQuery } from "dexie-react-hooks";

import { truncate } from "@/utils/text";

import { db } from "./db.ts";
import type { AppDatabase } from "./db.ts";
import { COPY_SUFFIX } from "./protocol-targets.ts";
import type { Target } from "./protocol-targets.ts";
import { STARTER_PROTOCOL_ID, starterProtocol } from "./starter-protocol.ts";
import { putEntry, putProtocol, putSettings, write } from "./write.ts";

export type SavedProtocol = ProtocolData & { id: string };
type Source = ProtocolData["sources"][number];

/** A source list holds at most this many sources (P-14). */
const MAX_SOURCES = DATA_LIMITS.sources;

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

/**
 * Writes entries as tombstones for the given targets, except the ones a live saved protocol holds (P-6, P-21), the
 * protocol just saved included: a target its new data still holds is held. A hidden target counts as held: it stays in
 * `targets` (ADR 0032). Only inside `write`, after the protocol's own record is written (a deleted one is a tombstone).
 */
async function deleteEntriesOf(database: AppDatabase, targetIds: string[]) {
	const held = new Set((await loadSaved(database)).flatMap((p) => p.targets.map((t) => t.id)));
	for (const targetId of new Set(targetIds)) {
		if (held.has(targetId)) continue;
		const rows = await database.entries.where("targetId").equals(targetId).toArray();
		for (const row of rows) if (!row.deleted) await putEntry(database, row.date, targetId, null);
	}
}

/**
 * Saves a protocol. `deleteEntriesOf` (P-21 Delete) also tombstones the entries of those targets, except targets that
 * another live saved protocol holds, hidden or not. One transaction: a save the schema refuses deletes nothing.
 */
export const saveProtocol = (
	id: string,
	data: ProtocolData,
	database: AppDatabase = db,
	options: { deleteEntriesOf?: string[] } = {}
) =>
	write(database, async () => {
		await putProtocol(database, id, data);
		if (options.deleteEntriesOf?.length) await deleteEntriesOf(database, options.deleteEntriesOf);
	});

export const setCurrentProtocol = (id: string, database: AppDatabase = db) =>
	write(database, () => putSettings(database, { currentProtocolId: id }));

/**
 * Removes a protocol (a tombstone). If it was the current one, the first remaining protocol by name becomes current;
 * with none left, the starter protocol is written again. With `deleteData` (P-6), the entries of its targets go too
 * (tombstones), except targets that another live saved protocol holds, hidden or not. All in one transaction.
 */
export const deleteProtocol = (
	id: string,
	database: AppDatabase = db,
	options: { deleteData?: boolean } = {}
) =>
	write(database, async () => {
		const wasCurrent = (await currentIdIn(database)) === id;
		const targetIds = (await database.protocols.get(id))?.data?.targets.map((t) => t.id) ?? [];
		await putProtocol(database, id, null);
		// Before the starter can be written again: its targets must not count as held by a protocol that is new
		if (options.deleteData) await deleteEntriesOf(database, targetIds);
		const remaining = (await loadSaved(database)).sort(byName);
		const [first] = remaining;
		if (!first) return ensureStarterIn(database);
		if (wasCurrent) await putSettings(database, { currentProtocolId: first.id });
	});

/**
 * A copy with a new id and " (copy)" after the name. Target ids stay: same exercise, one history (ADR 0021). The sources
 * and the hidden flags are copied with it (P-5, P-22).
 */
export const duplicateProtocol = (id: string, database: AppDatabase = db) =>
	write(database, async () => {
		const source = await database.protocols.get(id);
		if (!source?.data) throw new Error(`Protocol ${id} not found`);
		const copyId = crypto.randomUUID();
		// The name must stay within the schema's 100 characters
		const base = truncate(source.data.name, DATA_LIMITS.protocolName - COPY_SUFFIX.length);
		await putProtocol(database, copyId, { ...source.data, name: base + COPY_SUFFIX });
		return copyId;
	});

/**
 * The copy's own sources, then the copy itself at the end (P-14). Past 20, the oldest source after the first goes, so the
 * original and the 19 newest stay.
 */
function sourcesOfImport(copy: PublicProtocol): ProtocolData["sources"] {
	const { id, name, author, allowRepublish } = copy;
	const sources = [...copy.sources, { id, name, author, allowRepublish }];
	if (sources.length <= MAX_SOURCES) return sources;
	const [original, ...rest] = sources;
	return [original as Source, ...rest.slice(-(MAX_SOURCES - 1))];
}

/**
 * Saves a library protocol as the user's own, under the library copy's id, so "saved" means a record with that id
 * exists. From then on it's an ordinary protocol: edits change it in place, and saving it again adds nothing and
 * keeps those edits (P-13).
 */
export const saveLibraryProtocol = (protocol: PublicProtocol, database: AppDatabase = db) =>
	write(database, async () => {
		const saved = await database.protocols.get(protocol.id);
		if (saved && !saved.deleted) return;
		await putProtocol(database, protocol.id, {
			name: protocol.name,
			description: protocol.description,
			// A published copy has no hidden targets (P-31); the saved protocol starts with none hidden
			targets: protocol.targets.map((target) => {
				const copy: Target = { ...target };
				delete copy.hidden;
				return copy;
			}),
			sources: sourcesOfImport(protocol),
		});
	});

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
