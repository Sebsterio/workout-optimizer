// The sync service (ADR 0020, 0022): runs outside React, talks to POST /api/sync and writes through Dexie.
//
// One sync = push the outbox in batches, then pull until `more` is false. Triggers: start, the `online` event, a
// debounce after a local write, and an interval. It never runs in local mode, and only for the account whose data the
// device holds (`meta.accountId` must equal the session's user id: signed in is not enough, a different user's session
// must never push or pull into another account's data). It never runs twice at once: a request made during a sync
// queues exactly one more run.
import { call, isApiError } from "@/api/call.ts";
import { db, outboxKey } from "@/data/db.ts";
import {
	getCursor,
	getMeta,
	getMode,
	nodeIn,
	setMeta,
	usePendingCount,
	useRejectedCount,
} from "@/data/meta.ts";
import { SYNC_LIMITS, isNewer, mergeHlc, sync } from "@workout-optimizer/shared";
import type { Change, ChangeRef, PulledChange, SyncResponse } from "@workout-optimizer/shared";
import { useSyncExternalStore } from "react";

export type SyncStatus = "idle" | "syncing" | "error";

export interface SyncOptions {
	/** The id of the signed-in user, or null. Asked at every trigger, so a sign-in after the start needs no restart. */
	userId: () => string | null;
	/** Called once when the server answers 401 (the session ended). */
	onUnauthorized?: () => void;
	/** Wait after the last write before syncing. */
	debounceMs?: number;
	intervalMs?: number;
	/** A request that takes longer is aborted and counts as a network error. */
	requestTimeoutMs?: number;
}

// --- Status for the UI ---------------------------------------------------------------------------------------------

let status: SyncStatus = "idle";
const listeners = new Set<() => void>();
function setStatus(next: SyncStatus) {
	if (next === status) return;
	status = next;
	listeners.forEach((listener) => listener());
}

export const getSyncStatus = (): SyncStatus => status;

/** The status of the last run, the number of unsent changes and the number of records the server refused. */
export function useSyncStatus() {
	const current = useSyncExternalStore(
		(listener) => {
			listeners.add(listener);
			return () => void listeners.delete(listener);
		},
		() => status
	);
	return {
		status: current,
		pending: usePendingCount() ?? 0,
		/** Changes the server refused: kept on the device, counted in `pending`, not sent. */
		rejected: useRejectedCount() ?? 0,
	};
}

// --- Triggers ------------------------------------------------------------------------------------------------------

type Config = Required<Omit<SyncOptions, "onUnauthorized">> & Pick<SyncOptions, "onUnauthorized">;

/** The account's data was cleared or replaced while a sync ran: nothing of that run may be written. */
class AccountChanged extends Error {}

let config: Config | null = null;
/** Resolves when the refused marks of the latest start are cleared; every run waits for it. */
let ready: Promise<void> = Promise.resolve();
/** Set by a 401: the automatic triggers stop (they would only fail again). An explicit `syncNow` clears it. */
let unauthorized = false;
/** Set while the device's data is being cleared: no run starts (see `pauseSync`). */
let paused = false;
let running: Promise<void> | null = null;
let queued: Promise<void> | null = null;
let debounceTimer: ReturnType<typeof setTimeout> | undefined;

/** Starts the service and runs a sync at once. Returns `stop`, which removes every trigger. */
export function startSync(options: SyncOptions): () => void {
	const started: Config = {
		debounceMs: 2000,
		intervalMs: 60_000,
		requestTimeoutMs: 30_000,
		...options,
	};
	config = started;
	// Once per start every refused change gets another try (a fixed client or server); the server marks it again if it
	// still refuses it.
	ready = clearRejectedMarks().catch(() => undefined);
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

/**
 * Stops new runs and waits for the running one (and the one queued behind it) to finish. Call it before the device's
 * data is cleared, so a sync in flight can't write the old account's data back; `resumeSync` lets runs start again.
 */
export async function pauseSync(): Promise<void> {
	paused = true;
	clearTimeout(debounceTimer);
	while (running || queued) await (queued ?? running)?.catch(() => undefined);
}

export function resumeSync() {
	paused = false;
}

function request(): Promise<void> {
	if (paused) return Promise.resolve();
	if (!running) {
		const run: Promise<void> = runOnce()
			.catch(() => setStatus("error"))
			.finally(() => {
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
	await ready;
	const current = config;
	const userId = current?.userId();
	if (!current || !userId || (await getMode()) === "local") return;
	// Only the account whose data this device holds
	if ((await getMeta("accountId")) !== userId) return;
	setStatus("syncing");
	const run: Run = {
		accountId: userId,
		userId: current.userId,
		signal: () => AbortSignal.timeout(current.requestTimeoutMs),
	};
	try {
		await push(run);
		await pull(run);
		setStatus("idle");
	} catch (error) {
		if (error instanceof AccountChanged) {
			setStatus("idle");
		} else if (isApiError(error) && error.status === 401) {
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
		if (entry.rejected) continue; // refused by the server; tried again at the next start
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

/** What one run knows: the account it syncs for, and a fresh timeout for each request. */
interface Run {
	accountId: string;
	/** Asked before every request: the session may have changed during the run. */
	userId: () => string | null;
	signal: () => AbortSignal;
}

async function push(run: Run) {
	const changes = await pendingChanges();
	for (const changesOfRequest of batch(changes, await getCursor()))
		await send(run, changesOfRequest);
}

/**
 * The indexes of the changes a validation failure names (`changes.3.data.name`), ignoring any outside this batch. Only
 * a 400 with code `bad_request` counts; any other 400 (a proxy's, a different error) names nothing.
 */
function namedChanges(error: unknown, count: number): Set<number> {
	const found = new Set<number>();
	if (!isApiError(error) || error.status !== 400 || error.body?.error?.code !== "bad_request")
		return found;
	for (const path of error.body.error.fields ?? []) {
		const index = /(?:^|\.)changes\.(\d+)(?:\.|$)/.exec(path)?.[1];
		if (index !== undefined && Number(index) < count) found.add(Number(index));
	}
	return found;
}

/** Stops the run when the account changed since it started (here, or in another tab). */
async function assertAccount(run: Run) {
	if (run.userId() !== run.accountId || (await getMeta("accountId")) !== run.accountId)
		throw new AccountChanged();
}

/**
 * One push request. A 400 that names changes means the server refused those records: they are marked `rejected` (they
 * stay on the device and unsent) and the rest of the batch is sent again, so one invalid record can't stop the others.
 * Any other failure, including a 400 that names nothing, is treated like a network error: everything stays queued and
 * the next trigger tries again.
 */
async function send(run: Run, changes: Change[]): Promise<void> {
	if (changes.length === 0) return;
	await assertAccount(run);
	try {
		const response = await call(sync, {
			body: { cursor: await getCursor(), changes },
			signal: run.signal(),
		});
		// Accepted and ignored changes are both done. The response also carries the pull for this cursor.
		await applyResponse(run, response, [...response.accepted, ...response.ignored]);
	} catch (error) {
		const named = namedChanges(error, changes.length);
		if (named.size === 0) throw error;
		await markRejected(changes.filter((_, i) => named.has(i)));
		return send(
			run,
			changes.filter((_, i) => !named.has(i))
		);
	}
}

/** Marks refused changes in the outbox (only while the entry still holds the refused stamp). */
async function markRejected(changes: Change[]) {
	await db.transaction("rw", db.outbox, async () => {
		for (const change of changes) {
			const key = outboxKey(change.type, change.id);
			const entry = await db.outbox.get(key);
			if (entry?.hlc === change.hlc) await db.outbox.put({ ...entry, rejected: true });
		}
	});
}

async function clearRejectedMarks() {
	await db.outbox.toCollection().modify((entry) => {
		if (entry.rejected) delete entry.rejected;
	});
}

// --- Pull ----------------------------------------------------------------------------------------------------------

async function pull(run: Run) {
	for (;;) {
		await assertAccount(run);
		const response = await call(sync, {
			body: { cursor: await getCursor(), changes: [] },
			signal: run.signal(),
		});
		await applyResponse(run, response, []);
		if (!response.more) return;
	}
}

/**
 * Applies one response in one transaction: clears the pushed changes from the outbox, applies the pulled changes and
 * stores the cursor. The transaction first checks that the device still holds the data of the account the run is for
 * (the data may have been cleared or replaced meanwhile, here or in another tab) and writes nothing if not.
 */
async function applyResponse(run: Run, response: SyncResponse, pushed: ChangeRef[]) {
	await db.transaction("rw", db.allTables, async () => {
		if ((await getMeta("accountId", db)) !== run.accountId) throw new AccountChanged();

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

	// The pulled change replaces the record, so a pending (older) local change of it is obsolete
	await db.outbox.delete(outboxKey(change.type, change.id));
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
