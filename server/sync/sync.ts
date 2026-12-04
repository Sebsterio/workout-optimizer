// POST /api/sync (ADR 0020 and its addendum): push the client's changes in one transaction, then pull everything after
// its cursor. Last write wins per record, by hybrid logical clock stamp.

import {
	SYNC_LIMITS,
	clampHlc,
	isNewer,
	type Change,
	type ChangeRef,
	type PulledChange,
	type SyncRequest,
	type SyncResponse,
} from "@workout-optimizer/shared";
import mongoose from "mongoose";
import type { ClientSession } from "mongoose";

import { HttpError } from "../middleware/errors.ts";
import LogEntryRecord from "../models/log-entry-record.ts";
import ProgramRecord from "../models/program-record.ts";
import SettingsRecord from "../models/settings-record.ts";
import SyncCounter from "../models/sync-counter.ts";

// The three models share one schema shape; this types them as one.
const MODELS: Record<Change["type"], typeof ProgramRecord> = {
	program: ProgramRecord,
	logEntry: LogEntryRecord as unknown as typeof ProgramRecord,
	settings: SettingsRecord as unknown as typeof ProgramRecord,
};

const TYPES = Object.keys(MODELS) as Change["type"][];

/** A new user's first pushes can race on the counter's upsert (E11000): the whole transaction is retried. */
const MAX_ATTEMPTS = 3;

const isDuplicateKey = (err: unknown): boolean =>
	typeof err === "object" && err !== null && (err as { code?: unknown }).code === 11000;

/** A live log entry's id is its natural key, `<date>:<fieldId>`. */
function checkLogEntryIds(changes: Change[]): void {
	changes.forEach((change, i) => {
		if (change.type === "logEntry" && !change.deleted && change.id !== `${change.data.date}:${change.data.fieldId}`) {
			throw new HttpError(400, "bad_request", `Invalid fields: changes.${i}.id`, [`changes.${i}.id`]);
		}
	});
}

export async function sync(userId: string, { cursor, changes }: SyncRequest): Promise<SyncResponse> {
	checkLogEntryIds(changes);
	const user = new mongoose.Types.ObjectId(userId);

	let accepted: ChangeRef[] = [];
	let ignored: ChangeRef[] = [];
	if (changes.length > 0) {
		for (let attempt = 1; ; attempt++) {
			try {
				({ accepted, ignored } = await push(user, changes));
				break;
			} catch (err) {
				if (!isDuplicateKey(err) || attempt >= MAX_ATTEMPTS) throw err;
			}
		}
	}

	const page = await pull(user, cursor);
	return { accepted, ignored, ...page };
}

async function push(user: mongoose.Types.ObjectId, changes: Change[]) {
	const accepted: ChangeRef[] = [];
	const ignored: ChangeRef[] = [];
	await mongoose.connection.transaction(async (session: ClientSession) => {
		accepted.length = 0;
		ignored.length = 0;
		// The counter first: this write serializes a user's concurrent pushes.
		const counter = await SyncCounter.findOneAndUpdate(
			{ userId: user },
			{ $inc: { rev: changes.length } },
			{ upsert: true, returnDocument: "after", session, lean: true }
		);
		if (!counter) throw new Error("sync counter upsert returned nothing");
		const lastRev = counter.rev;
		const firstRev = lastRev - changes.length + 1;

		for (const [i, change] of changes.entries()) {
			const ref: ChangeRef = { type: change.type, id: change.id, hlc: change.hlc };
			const hlc = clampHlc(change.hlc, Date.now());
			const Record = MODELS[change.type];
			const filter = { userId: user, id: change.id };
			const stored = await Record.findOne(filter, { hlc: 1 }, { session, lean: true });
			if (!isNewer(hlc, stored?.hlc)) {
				ignored.push(ref);
				continue;
			}
			const rev = firstRev + i;
			await Record.updateOne(
				filter,
				change.deleted
					? { $set: { hlc, rev, deleted: true }, $unset: { data: 1 } }
					: { $set: { hlc, rev, deleted: false, data: change.data } },
				{ upsert: true, session }
			);
			accepted.push(ref);
		}
	});
	return { accepted, ignored };
}

async function pull(user: mongoose.Types.ObjectId, cursor: number) {
	const { pullMaxChanges, pullMaxBytes } = SYNC_LIMITS;
	const found: PulledChange[] = [];
	await mongoose.connection.transaction(
		async (session: ClientSession) => {
			found.length = 0;
			// One after another: a session runs one operation at a time.
			const lists: PulledChange[][] = [];
			for (const type of TYPES) {
				const records = await MODELS[type]
					.find({ userId: user, rev: { $gt: cursor } }, { _id: 0, id: 1, hlc: 1, rev: 1, deleted: 1, data: 1 }, { session })
					.sort({ rev: 1 })
					.limit(pullMaxChanges + 1)
					.lean();
				lists.push(
					records.map(({ id, hlc, rev, deleted, data }) => {
						const base = { type, id, hlc, deleted, rev };
						return (deleted ? base : { ...base, data }) as PulledChange;
					})
				);
			}
			found.push(...lists.flat().sort((a, b) => a.rev - b.rev));
		},
		{ readConcern: { level: "snapshot" } }
	);

	const changes: PulledChange[] = [];
	let bytes = 0;
	for (const change of found) {
		if (changes.length >= pullMaxChanges || (changes.length > 0 && bytes > pullMaxBytes)) break;
		changes.push(change);
		bytes += Buffer.byteLength(JSON.stringify(change));
	}
	return {
		changes,
		cursor: changes.length > 0 ? changes[changes.length - 1]!.rev : cursor,
		more: found.length > changes.length,
	};
}
