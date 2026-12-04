// The sync service (ADR 0020, 0022): runs outside React, talks to POST /api/sync and writes through Dexie.
//
// One sync = push the outbox in batches, then pull until `more` is false. Triggers: start, the `online` event, a
// debounce after a local write, and an interval. It never runs in local mode or while signed out, and never twice at
// once: a request made during a sync queues exactly one more run.
import { call, isApiError } from "@/api/call.ts";
import { db, outboxKey } from "@/data/db.ts";
import { getCursor, getMeta, getMode, nodeIn, setMeta, usePendingCount } from "@/data/meta.ts";
import { SYNC_LIMITS, isNewer, mergeHlc, sync } from "@workout-optimizer/shared";
import type { Change, ChangeRef, PulledChange, SyncResponse } from "@workout-optimizer/shared";
import { useSyncExternalStore } from "react";

export type SyncStatus = "idle" | "syncing" | "error";

export interface SyncOptions {
	/** Asked at every trigger, so a sign-in after the start needs no restart. */
	isSignedIn: () => boolean;
	/** Called once when the server answers 401 (the session ended). */
	onUnauthorized?: () => void;
	/** Wait after the last write before syncing. */
	debounceMs?: number;
	intervalMs?: number;
}

// --- Status for the UI ---------------------------------------------------------------------------------------------

let status: SyncStatus = "idle";
const listeners = new Set<() => void>();
function setStatus(next: SyncStatus) {
	status = next;
	listeners.forEach((listener) => listener());
}

export const getSyncStatus = (): SyncStatus => status;

/** The status of the last run and the number of unsent changes. */
export function useSyncStatus() {
	const current = useSyncExternalStore(
		(listener) => {
			listeners.add(listener);
			return () => void listeners.delete(listener);
		},
		() => status
	);
	return { status: current, pending: usePendingCount() ?? 0 };
}

// --- Triggers ------------------------------------------------------------------------------------------------------

type Config = Required<Omit<SyncOptions, "onUnauthorized">> & Pick<SyncOptions, "onUnauthorized">;

let config: Config | null = null;
/** Set by a 401: the automatic triggers stop (they would only fail again). An explicit `syncNow` clears it. */
let unauthorized = false;
let running: Promise<void> | null = null;
let queued: Promise<void> | null = null;
let debounceTimer: ReturnType<typeof setTimeout> | undefined;

/** Starts the service and runs a sync at once. Returns `stop`, which removes every trigger. */
export function startSync(options: SyncOptions): () => void {
	const started: Config = { debounceMs: 2000, intervalMs: 60_000, ...options };
	config = started;
	unauthorized = false;
	const automatic = () => {
		if (config === started && !unauthorized) void request();
	};
	window.addEventListener("online", automatic);
	const interval = setInterval(automatic, started.intervalMs);
	automatic();
	return () => {
		window.removeEventListener("online", automatic);
		clearInterval(interval);
		clearTimeout(debounceTimer);
		if (config === started) config = null;
	};
}

/** The data layer calls this after every write; the sync starts `debounceMs` after the last call. */
export function scheduleSync() {
	const scheduled = config;
	if (!scheduled) return;
	clearTimeout(debounceTimer);
	debounceTimer = setTimeout(() => {
		if (config === scheduled && !unauthorized) void request();
	}, scheduled.debounceMs);
}

/** Runs one sync now (or queues one behind the running one). Never rejects; failures set the status. */
export function syncNow(): Promise<void> {
	if (!config) return Promise.resolve();
	unauthorized = false;
	return request();
}

function request(): Promise<void> {
	if (!running) {
		const run: Promise<void> = runOnce().finally(() => {
			if (running === run) running = null;
		});
		running = run;
		return run;
	}
	// Everything requested during a run shares one more run, which starts when this one has finished.
	queued ??= running.then(() => {
		queued = null;
		return request();
	});
	return queued;
}

async function runOnce() {
	const current = config;
	if (!current?.isSignedIn() || (await getMode()) === "local") return;
	setStatus("syncing");
	try {
		await push();
		await pull();
		setStatus("idle");
	} catch (error) {
		if (isApiError(error) && error.status === 401) {
			unauthorized = true;
			setStatus("idle");
			current.onUnauthorized?.();
		} else {
			// Network error or a 5xx: everything unsent stays in the outbox; the next trigger tries again.
			setStatus("error");
		}
	}
}

// --- Push ----------------------------------------------------------------------------------------------------------

const byteLength = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length;

/**
 * The outbox as changes, built from the current records: the outbox holds only keys and stamps. An entry whose record
 * is gone (the data was cleared) is dropped.
 */
async function pendingChanges(): Promise<Change[]> {
	const changes: Change[] = [];
	for (const entry of await db.outbox.orderBy("key").toArray()) {
		const record = await db.recordTables[entry.type].get(entry.id);
		if (!record) {
			await db.outbox.delete(entry.key);
			continue;
		}
		const { id, hlc, deleted, data } = record;
		// The ids and data were validated when written; the server validates again. The union is too wide for TypeScript.
		changes.push({ type: entry.type, id, hlc, deleted, ...(deleted ? {} : { data }) } as Change);
	}
	return changes;
}

/**
 * Splits changes into requests of at most `pushMaxChanges` changes and under `pushMaxBytes` serialized bytes. A change
 * that is too big alone goes in a request of its own. Sizes are counted for a request with this cursor.
 */
function batch(changes: Change[], cursor: number): Change[][] {
	const envelope = byteLength({ cursor, changes: [] });
	const batches: Change[][] = [];
	let current: Change[] = [];
	let bytes = envelope;
	for (const change of changes) {
		const added = byteLength(change) + (current.length > 0 ? 1 : 0); // the comma between changes
		const full =
			current.length >= SYNC_LIMITS.pushMaxChanges || bytes + added >= SYNC_LIMITS.pushMaxBytes;
		if (current.length > 0 && full) {
			batches.push(current);
			current = [];
			bytes = envelope;
		}
		bytes += byteLength(change) + (current.length > 0 ? 1 : 0);
		current.push(change);
	}
	if (current.length > 0) batches.push(current);
	return batches;
}

async function push() {
	const changes = await pendingChanges();
	for (const changesOfRequest of batch(changes, await getCursor())) {
		const response = await call(sync, {
			body: { cursor: await getCursor(), changes: changesOfRequest },
		});
		// Accepted and ignored changes are both done. The response also carries the pull for this cursor.
		await applyResponse(response, [...response.accepted, ...response.ignored]);
	}
}

// --- Pull ----------------------------------------------------------------------------------------------------------

async function pull() {
	for (;;) {
		const response = await call(sync, { body: { cursor: await getCursor(), changes: [] } });
		await applyResponse(response, []);
		if (!response.more) return;
	}
}

/**
 * Applies one response in one transaction: clears the pushed changes from the outbox, applies the pulled changes and
 * stores the cursor.
 */
async function applyResponse(response: SyncResponse, pushed: ChangeRef[]) {
	await db.transaction("rw", db.allTables, async () => {
		for (const { type, id, hlc } of pushed) {
			// Only if the entry still holds the stamp that was pushed. An edit made during the push replaced the entry
			// with a newer stamp, and that change hasn't been sent.
			const key = outboxKey(type, id);
			if ((await db.outbox.get(key))?.hlc === hlc) await db.outbox.delete(key);
		}

		const node = await nodeIn(db);
		let clock = (await getMeta("clock", db)) ?? null;
		for (const change of response.changes) {
			// Every pulled stamp goes into the clock, so the next local stamp is newer than all of them.
			clock = mergeHlc(clock, change.hlc, node, Date.now());
			await applyPulledChange(change);
		}
		if (clock) await setMeta("clock", clock, db);

		// Stored as given: it can be lower than the cursor sent (the server reset it), and that is right.
		await setMeta("cursor", response.cursor, db);
	});
}

/** Last write wins by stamp, except that a pending local change beats an older pulled one. Inside a transaction. */
async function applyPulledChange(change: PulledChange) {
	const pending = await db.outbox.get(outboxKey(change.type, change.id));
	if (pending && pending.hlc >= change.hlc) return; // ours is newer and will be pushed
	const table = db.recordTables[change.type];
	if (!isNewer(change.hlc, (await table.get(change.id))?.hlc)) return;

	const { id, hlc, deleted } = change;
	// A tombstone keeps no data.
	const row = { id, hlc, deleted, ...(change.deleted ? {} : { data: change.data }) };
	if (change.type === "logEntry") {
		const separator = id.indexOf(":");
		await table.put({ ...row, date: id.slice(0, separator), fieldId: id.slice(separator + 1) });
	} else {
		await table.put(row);
	}
}
