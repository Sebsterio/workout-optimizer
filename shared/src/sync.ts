// The sync wire format (ADR 0020, addendum of 2026-12-04): one endpoint, POST /api/sync, that pushes the client's
// outbox and pulls everything after its cursor. Step 9 builds the server side and step 10 the client.
// Approved on #93 (2026-12-04). Steps 9 and 10 build on it.

import { z } from "zod";

import { endpoint, Uuid } from "./contract.ts";

// ------------------------------------------------------------------------------------------------------------------
// Hybrid logical clock stamp

/**
 * `<wall>:<counter>:<node>`, fixed width, so comparing two stamps as strings compares them in time order:
 * - wall: Unix time in ms, 15 digits, zero-padded (13 digits today; 15 lasts until the year 33658);
 * - counter: 5 digits, zero-padded; orders events within one ms, reset when the wall advances;
 * - node: 16 lowercase hex digits, a random id per device (created once, kept in IndexedDB), which breaks ties.
 *
 * Example: `001796358870123:00002:9f3c1a7be2d04c55`.
 */
export const Hlc = z.string().regex(/^\d{15}:\d{5}:[0-9a-f]{16}$/);
export type Hlc = z.infer<typeof Hlc>;

/** The server clamps a stamp's wall time to at most this far past its own clock (ADR 0020). */
export const HLC_MAX_DRIFT_MS = 60_000;

// ------------------------------------------------------------------------------------------------------------------
// Records (ADR 0021's data model; step 9 builds the Mongoose side)

/** Protocol ids: client UUIDs; the starter protocol's id is fixed. */
export const ProtocolId = z.union([Uuid, z.literal("standard")]);
/** Target ids: client UUIDs; the starter protocol's targets have fixed ids (`standard-arms`, …). */
export const TargetId = z.union([Uuid, z.string().regex(/^standard-[a-z]{1,20}$/)]);
/** Level and metric ids are local to their target. */
const LocalId = z.string().regex(/^[A-Za-z0-9_-]{1,36}$/);

const Level = z.strictObject({
	id: LocalId,
	label: z.string().trim().min(1).max(30),
	intensity: z.int().min(0).max(10),
	recovery: z.int().min(0).max(14), // days of recovery after this level
});
const Metric = z.strictObject({
	id: LocalId,
	label: z.string().trim().min(1).max(30),
	type: z.enum(["number", "checkbox"]),
	default: z.union([z.number(), z.boolean()]).optional(),
});
const Target = z.strictObject({
	id: TargetId,
	name: z.string().trim().min(1).max(50),
	description: z.string().max(1000).optional(),
	/** An icon key from the client's icon set (e.g. "arms"), not a URL (today's stores a bundled asset URL). */
	icon: z.string().regex(/^[a-z0-9-]{1,30}$/),
	levels: z.array(Level).max(6),
	metrics: z.array(Metric).max(4),
});

export const ProtocolData = z.strictObject({
	name: z.string().trim().min(1).max(100),
	description: z.string().max(2000),
	targets: z.array(Target).max(30),
});
export type ProtocolData = z.infer<typeof ProtocolData>;

/** A published copy of a protocol: its own id, the author's display name and the publication time. */
export const PublicProtocol = z.strictObject({
	...ProtocolData.shape,
	id: Uuid,
	author: z.string(),
	publishedAt: z.iso.datetime(),
});
export type PublicProtocol = z.infer<typeof PublicProtocol>;

/** An entry's date: the user's local calendar date. */
export const LocalDate = z.iso.date(); // YYYY-MM-DD

export const EntryData = z.strictObject({
	date: LocalDate,
	targetId: TargetId,
	intensity: z.int().min(0).max(10),
	recovery: z.int().min(0).max(14),
	/** Values by metric id. */
	params: z.record(LocalId, z.union([z.number(), z.boolean()])),
	notes: z.string().max(1000).optional(),
});
export type EntryData = z.infer<typeof EntryData>;

/** One per user, fixed id `settings`: only the current protocol (ADR 0020). */
export const SettingsData = z.strictObject({ currentProtocolId: ProtocolId.nullable() });
export type SettingsData = z.infer<typeof SettingsData>;

/** An entry's id is its natural key, `<date>:<targetId>`, so two devices logging the same day and target merge. */
export const EntryId = z.string().regex(/^\d{4}-\d{2}-\d{2}:[A-Za-z0-9-]{1,36}$/);

// ------------------------------------------------------------------------------------------------------------------
// Changes

const stamp = { hlc: Hlc };
const live = <T extends string, I extends z.ZodType, D extends z.ZodType>(type: T, id: I, data: D) =>
	z.strictObject({ type: z.literal(type), id, ...stamp, deleted: z.literal(false), data });
const tombstone = <T extends string, I extends z.ZodType>(type: T, id: I) =>
	z.strictObject({ type: z.literal(type), id, ...stamp, deleted: z.literal(true) });

/**
 * One record's new state: the whole record (last write wins per record, by stamp), or a tombstone with no data.
 * The server checks that an entry's id matches its date and targetId.
 */
export const Change = z.discriminatedUnion("type", [
	z.discriminatedUnion("deleted", [live("protocol", ProtocolId, ProtocolData), tombstone("protocol", ProtocolId)]),
	z.discriminatedUnion("deleted", [live("entry", EntryId, EntryData), tombstone("entry", EntryId)]),
	z.discriminatedUnion("deleted", [
		live("settings", z.literal("settings"), SettingsData),
		tombstone("settings", z.literal("settings")),
	]),
]);
export type Change = z.infer<typeof Change>;

/** A pulled change also carries the server's revision for that user. */
export const PulledChange = z.intersection(Change, z.object({ rev: z.int().min(1) }));
export type PulledChange = z.infer<typeof PulledChange>;

/** Names a pushed change by its type, id and the stamp the client sent, so the client can clear it from its outbox. */
export const ChangeRef = z.strictObject({ type: z.enum(["protocol", "entry", "settings"]), id: z.string(), hlc: Hlc });
export type ChangeRef = z.infer<typeof ChangeRef>;

// ------------------------------------------------------------------------------------------------------------------
// Cursor, paging and batching

/**
 * The cursor is the last revision the client has applied: the user's revision counter, an integer. 0 means "from the
 * start". The client keeps it as given and never computes with it.
 */
export const Cursor = z.int().min(0);

export const SYNC_LIMITS = {
	/**
	 * The JSON body limit for POST /api/sync only; the rest of the API keeps step 6's 100 kb. The schemas cap one
	 * protocol at about 72 kb of ASCII, and string limits count characters, so in a 3-byte script it reaches about
	 * 215 kb. This keeps the largest valid change pushable.
	 */
	serverBodyLimitBytes: 256_000,
	/** Push: at most this many changes per request… */
	pushMaxChanges: 100,
	/**
	 * …and the client stops adding changes before the serialized request passes this size (UTF-8 bytes). A single
	 * change bigger than this goes alone in its own request.
	 */
	pushMaxBytes: 90_000,
	/** Pull: at most this many changes per response, in revision order… */
	pullMaxChanges: 500,
	/** …and the server stops adding changes once the page passes this size (it always sends at least one). */
	pullMaxBytes: 1_000_000,
} as const;

export const SyncRequest = z.strictObject({
	cursor: Cursor,
	changes: z.array(Change).max(SYNC_LIMITS.pushMaxChanges),
});
export type SyncRequest = z.infer<typeof SyncRequest>;

export const SyncResponse = z.strictObject({
	/** Written: the stamp was newer than the stored one. */
	accepted: z.array(ChangeRef),
	/** Not written: a duplicate or an older stamp. The client clears these from its outbox too. */
	ignored: z.array(ChangeRef),
	/** Every change after the request's cursor, in revision order, the client's own just-pushed changes included. */
	changes: z.array(PulledChange),
	/**
	 * The revision of the last change in `changes`, or the request's cursor when there are none. A cursor beyond the
	 * user's counter (another account's, or from before a restore) starts again from 0, so this can be lower than the
	 * cursor sent.
	 */
	cursor: Cursor,
	/** More changes wait after `cursor`: the client asks again with `changes: []` until this is false. */
	more: z.boolean(),
});
export type SyncResponse = z.infer<typeof SyncResponse>;

export const sync = endpoint({
	method: "POST",
	path: "/api/sync",
	auth: "required",
	request: { body: SyncRequest },
	response: { status: 200, body: SyncResponse },
});
