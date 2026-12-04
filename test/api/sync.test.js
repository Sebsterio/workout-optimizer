// POST /api/sync (M4 step 9, ADR 0020 and its addendum of 2026-12-04, #95): the sync endpoint and the data model behind
// it. Spike A's seven scenarios, then access, validation, push and pull, paging, limits, per-user scoping, the model's
// constraints and transactions. A "device" is a clock with its own node plus a local copy of the records
// (sync-helpers.js).
import { randomUUID } from "node:crypto";
import * as shared from "@workout-optimizer/shared";
import { describe, expect, it, vi } from "vitest";

import LogEntryRecord from "../../server/models/log-entry-record.ts";
import Program from "../../server/models/program.ts";
import ProgramRecord from "../../server/models/program-record.ts";
import PublicProgram from "../../server/models/public-program.ts";
import SettingsRecord from "../../server/models/settings-record.ts";
import SyncCounter from "../../server/models/sync-counter.ts";
import { api, authGuardTests, authed, mongoose, registerUser, useDatabase } from "./helpers.js";
import {
	SYNC,
	createDevice,
	day,
	fieldData,
	liveIds,
	logChange,
	logEntryId,
	post,
	programChange,
	programData,
	pushOnly,
	refOf,
	settingsChange,
	stampAt,
	tombstone,
} from "./sync-helpers.js";

useDatabase();

const { SYNC_LIMITS } = shared;
const raw = (name) => mongoose.connection.db.collection(name);
/** A fixed point in time for the devices' clocks, close enough to server time that the clamp never touches a stamp. */
const BASE = Date.now();
/** A device clock that always reads `BASE + ms`. */
const at = (ms) => () => BASE + ms;
/** The records a device holds, as comparable plain objects (no rev), sorted. */
const view = (device) =>
	[...device.records.values()]
		.map(({ type, id, hlc, deleted, data }) => ({ type, id, hlc, deleted, ...(data && { data }) }))
		.sort((x, y) => `${x.type}:${x.id}`.localeCompare(`${y.type}:${y.id}`));
const FIELD = "standard-arms";

// ------------------------------------------------------------------------------------------------------------------
// Spike A's scenarios (ADR 0020)

describe("spike A scenarios", () => {
	it("1. offline edits on A reach B, and B's earlier entries survive on A", async () => {
		const user = await registerUser();
		const a = createDevice(user, { now: at(1000) });
		const b = createDevice(user, { now: at(0) });
		const f = randomUUID();

		const earlier = logChange(day(0), f, b.stamp(), { intensity: 2 });
		await b.push([earlier]);

		// A was offline: it never saw B's entry. Its edits cover all three record types.
		const p = randomUUID();
		const edits = [logChange(day(1), f, a.stamp()), logChange(day(2), f, a.stamp()), programChange(p, a.stamp()), settingsChange(a.stamp(), p)];
		const res = await a.push(edits);
		expect(res.accepted).toEqual(edits.map(refOf));
		expect(res.ignored).toEqual([]);

		await b.pull();
		const expectedLogs = [day(0), day(1), day(2)].map((d) => logEntryId(d, f));
		for (const device of [a, b]) {
			expect(liveIds(device, "logEntry")).toEqual(expectedLogs);
			expect(liveIds(device, "program")).toEqual([p]);
			expect(device.get("settings", "settings").data).toEqual({ currentProgramId: p });
		}
		expect(a.get("logEntry", logEntryId(day(0), f)).data.intensity).toBe(2);
		expect(view(a)).toEqual(view(b));
	});

	it("2. edits to different fields on the same day are both kept", async () => {
		const user = await registerUser();
		const a = createDevice(user, { now: at(0) });
		const b = createDevice(user, { now: at(10) });
		const f1 = randomUUID();
		const f2 = randomUUID();
		await a.push([logChange(day(0), f1, a.stamp(), { intensity: 1 })]);
		await b.push([logChange(day(0), f2, b.stamp(), { intensity: 7 })]);
		await a.pull();
		for (const device of [a, b]) {
			expect(liveIds(device, "logEntry")).toEqual([logEntryId(day(0), f1), logEntryId(day(0), f2)].sort());
			expect(device.get("logEntry", logEntryId(day(0), f1)).data.intensity).toBe(1);
			expect(device.get("logEntry", logEntryId(day(0), f2)).data.intensity).toBe(7);
		}
	});

	describe("3. two edits to the same log entry converge on the later stamp, in either sync order", () => {
		it.each([
			["the earlier edit syncs first", true],
			["the later edit syncs first", false],
		])("%s", async (_name, earlierFirst) => {
			const user = await registerUser();
			const a = createDevice(user, { now: at(0) });
			const b = createDevice(user, { now: at(5000) });
			const earlier = logChange(day(0), FIELD, a.stamp(), { intensity: 3 });
			const later = logChange(day(0), FIELD, b.stamp(), { intensity: 9 });

			const first = earlierFirst ? await a.push([earlier]) : await b.push([later]);
			expect(first.accepted).toEqual([refOf(earlierFirst ? earlier : later)]);
			const second = earlierFirst ? await b.push([later]) : await a.push([earlier]);
			if (earlierFirst) {
				expect(second.accepted).toEqual([refOf(later)]);
				expect(second.ignored).toEqual([]);
			} else {
				expect(second.accepted).toEqual([]);
				expect(second.ignored).toEqual([refOf(earlier)]);
			}

			await a.pull();
			await b.pull();
			for (const device of [a, b]) {
				const record = device.get("logEntry", logEntryId(day(0), FIELD));
				expect(record.data.intensity).toBe(9);
				expect(record.hlc).toBe(later.hlc);
			}
			expect(view(a)).toEqual(view(b));
		});
	});

	describe("3b. two devices editing one program keep only the later program (whole-program last write wins)", () => {
		it.each([
			["the earlier edit syncs first", true],
			["the later edit syncs first", false],
		])("%s", async (_name, earlierFirst) => {
			const user = await registerUser();
			const a = createDevice(user, { now: at(0) });
			const b = createDevice(user, { now: at(5000) });
			const p = randomUUID();
			const fieldA = randomUUID();
			const fieldB = randomUUID();
			const earlier = programChange(p, a.stamp(), programData({ name: "From A", fields: [fieldData(fieldA, { name: "A's field" })] }));
			const later = programChange(p, b.stamp(), programData({ name: "From B", fields: [fieldData(fieldB, { name: "B's field" })] }));

			if (earlierFirst) {
				await a.push([earlier]);
				await b.push([later]);
			} else {
				await b.push([later]);
				await a.push([earlier]);
			}
			await a.pull();
			await b.pull();
			for (const device of [a, b]) {
				const program = device.get("program", p);
				expect(program.hlc).toBe(later.hlc);
				expect(program.data.name).toBe("From B");
				// Not merged: A's field is gone.
				expect(program.data.fields.map((f) => f.id)).toEqual([fieldB]);
			}
		});
	});

	describe("4. delete against edit: the later one wins, in both directions and both arrival orders", () => {
		it.each([
			["a later delete beats an earlier edit, the edit arriving first", true, false],
			["a later delete beats an earlier edit, the delete arriving first", true, true],
			["a later edit beats an earlier delete, the delete arriving first", false, false],
			["a later edit beats an earlier delete, the edit arriving first", false, true],
		])("%s", async (_name, laterIsDelete, laterArrivesFirst) => {
			const user = await registerUser();
			const a = createDevice(user, { now: at(0) });
			const b = createDevice(user, { now: at(5000) });
			const id = logEntryId(day(0), FIELD);
			const earlier = laterIsDelete ? logChange(day(0), FIELD, a.stamp(), { intensity: 4 }) : tombstone("logEntry", id, a.stamp());
			const later = laterIsDelete ? tombstone("logEntry", id, b.stamp()) : logChange(day(0), FIELD, b.stamp(), { intensity: 6 });

			const [first, second] = laterArrivesFirst
				? [
						[b, later],
						[a, earlier],
					]
				: [
						[a, earlier],
						[b, later],
					];
			await first[0].push([first[1]]);
			const res = await second[0].push([second[1]]);
			// Whichever arrives second: accepted when it is the later one, ignored when it is the earlier one.
			if (laterArrivesFirst) expect(res.ignored).toEqual([refOf(earlier)]);
			else expect(res.accepted).toEqual([refOf(later)]);

			await a.pull();
			await b.pull();
			for (const device of [a, b]) {
				const record = device.get("logEntry", id);
				expect(record.hlc).toBe(later.hlc);
				expect(record.deleted).toBe(laterIsDelete);
				if (laterIsDelete) expect(record).not.toHaveProperty("data");
				else expect(record.data.intensity).toBe(6);
			}
		});
	});

	it("5. a retried push creates no duplicate and no new record revision", async () => {
		const user = await registerUser();
		const device = createDevice(user);
		const p = randomUUID();
		const changes = [logChange(day(0), FIELD, device.stamp()), programChange(p, device.stamp())];

		// The first response is "lost": the device keeps its cursor and sends the same changes again.
		const first = await post(user, { cursor: 0, changes });
		expect(first.status).toBe(200);
		expect(first.body.accepted).toEqual(changes.map(refOf));
		const revsBefore = {
			logEntries: (await raw("logEntries").findOne({})).rev,
			programs: (await raw("programs").findOne({})).rev,
		};

		const retry = await post(user, { cursor: 0, changes });
		expect(retry.status).toBe(200);
		expect(retry.body.accepted).toEqual([]);
		expect(retry.body.ignored).toEqual(changes.map(refOf));
		// The pull half still returns each record once, with the revision it already had.
		expect(retry.body.changes).toEqual(first.body.changes);

		expect(await raw("logEntries").countDocuments()).toBe(1);
		expect(await raw("programs").countDocuments()).toBe(1);
		const revsAfter = {
			logEntries: (await raw("logEntries").findOne({})).rev,
			programs: (await raw("programs").findOne({})).rev,
		};
		expect(revsAfter).toEqual(revsBefore);

		await device.pull();
		expect(device.received).toHaveLength(2);
	});

	describe("6. clock skew", () => {
		it("a stamp 1 hour ahead is clamped to server time plus 60 s, so an honest edit after the clamp window wins", async () => {
			const user = await registerUser();
			const realNow = Date.now;
			const skewed = createDevice(user, { now: () => Date.now() + 3_600_000 });
			const honest = createDevice(user, { now: () => Date.now() });
			const id = logEntryId(day(0), FIELD);

			const sent = logChange(day(0), FIELD, skewed.stamp(), { intensity: 10 });
			const before = Date.now();
			const res = await skewed.push([sent]);
			const after = Date.now();
			// Named by the stamp the client sent, so it can clear its outbox...
			expect(res.accepted).toEqual([refOf(sent)]);
			// ...but stored, and pulled, with the clamped stamp: counter and node kept.
			const stored = res.changes.find((c) => c.id === id);
			const sentParts = shared.parseHlc(sent.hlc);
			const storedParts = shared.parseHlc(stored.hlc);
			expect(sentParts.wall).toBeGreaterThan(after + 3_000_000);
			expect(storedParts.wall).toBeGreaterThanOrEqual(before + 60_000);
			expect(storedParts.wall).toBeLessThanOrEqual(after + 60_000);
			expect(storedParts.counter).toBe(sentParts.counter);
			expect(storedParts.node).toBe(sentParts.node);

			// Inside the clamp window an honest edit is older than the clamped stamp and loses...
			const early = logChange(day(0), FIELD, honest.stamp(), { intensity: 1 });
			expect((await honest.push([early])).ignored).toEqual([refOf(early)]);

			// ...but once the server's clock is past the window (its Date.now moved on by 2 minutes), it wins.
			const spy = vi.spyOn(Date, "now").mockImplementation(() => realNow() + 120_000);
			try {
				const stamp = shared.formatHlc({ wall: realNow() + 120_000, counter: 0, node: honest.node });
				const late = logChange(day(0), FIELD, stamp, { intensity: 2 });
				const lateRes = await honest.push([late]);
				expect(lateRes.accepted).toEqual([refOf(late)]);
				expect(lateRes.ignored).toEqual([]);
			} finally {
				spy.mockRestore();
			}
			await skewed.pull();
			for (const device of [honest, skewed]) {
				expect(device.get("logEntry", id).data.intensity).toBe(2);
			}
		});

		it("a device 10 minutes behind that received newer stamps still wins with its next edit", async () => {
			const user = await registerUser();
			const a = createDevice(user, { now: () => Date.now() });
			const behind = createDevice(user, { now: () => Date.now() - 600_000 });
			const stale = createDevice(user, { now: () => Date.now() - 600_000 });
			const id = logEntryId(day(0), FIELD);

			const fromA = logChange(day(0), FIELD, a.stamp(), { intensity: 5 });
			await a.push([fromA]);

			// A device that never heard of A's edit stamps 10 minutes in the past, so its edit loses.
			const lost = logChange(day(0), FIELD, stale.stamp(), { intensity: 1 });
			expect((await stale.push([lost])).ignored).toEqual([refOf(lost)]);

			// A device with the same skew that pulled first merges A's stamp into its clock, and its next edit is newer.
			await behind.pull();
			const edit = logChange(day(0), FIELD, behind.stamp(), { intensity: 8 });
			expect(shared.isNewer(edit.hlc, fromA.hlc)).toBe(true);
			expect(shared.parseHlc(edit.hlc).wall).toBe(shared.parseHlc(fromA.hlc).wall);
			const res = await behind.push([edit]);
			expect(res.accepted).toEqual([refOf(edit)]);

			await a.pull();
			expect(a.get("logEntry", id).data.intensity).toBe(8);
			expect(a.get("logEntry", id).hlc).toBe(edit.hlc);
		});
	});

	describe("7. two devices pushing concurrently while a third pulls: the third ends up with all 40", () => {
		/** The third device pulled everything exactly once: 40 records, each once, in increasing revision order. */
		const expectAll40 = (device) => {
			expect(device.records.size).toBe(40);
			expect(device.live("logEntry")).toHaveLength(20);
			expect(device.live("program")).toHaveLength(20);
			expect(device.received).toHaveLength(40);
			const revs = device.received.map((c) => c.rev);
			for (let i = 1; i < revs.length; i++) expect(revs[i]).toBeGreaterThan(revs[i - 1]);
		};

		it("in several small requests each, with the third device pulling all the while", async () => {
			const user = await registerUser();
			const a = createDevice(user, { now: at(0) });
			const b = createDevice(user, { now: at(0) });
			const c = createDevice(user, { now: at(0) });
			const entries = Array.from({ length: 20 }, (_, i) => logChange(day(i), FIELD, a.stamp()));
			const programs = Array.from({ length: 20 }, () => programChange(randomUUID(), b.stamp()));
			const pushBatches = async (device, changes) => {
				for (let i = 0; i < changes.length; i += 5) await device.push(changes.slice(i, i + 5));
			};
			const pulling = async () => {
				for (let i = 0; i < 6; i++) await c.pull();
			};

			await Promise.all([pushBatches(a, entries), pushBatches(b, programs), pulling()]);
			await c.pull();
			expectAll40(c);
			// A and B converge too.
			await a.pull();
			await b.pull();
			expect(view(a)).toEqual(view(c));
			expect(view(b)).toEqual(view(c));
		});

		it("in one request of 20 each, sent at the same time", async () => {
			const user = await registerUser();
			const a = createDevice(user, { now: at(0) });
			const b = createDevice(user, { now: at(0) });
			const c = createDevice(user, { now: at(0) });
			const entries = Array.from({ length: 20 }, (_, i) => logChange(day(i), FIELD, a.stamp()));
			const programs = Array.from({ length: 20 }, () => programChange(randomUUID(), b.stamp()));
			const [ra, rb] = await Promise.all([a.push(entries), b.push(programs)]);
			expect(ra.accepted).toHaveLength(20);
			expect(rb.accepted).toHaveLength(20);
			await c.pull();
			expectAll40(c);
		});

		it("two first pushes of a new user race for the revision counter, and both succeed (the counter upsert is retried)", async () => {
			for (let round = 0; round < 5; round++) {
				const user = await registerUser();
				const a = createDevice(user);
				const b = createDevice(user);
				const [ra, rb] = await Promise.all([
					a.push([logChange(day(0), FIELD, a.stamp())]),
					b.push([logChange(day(1), FIELD, b.stamp())]),
				]);
				expect(ra.accepted).toHaveLength(1);
				expect(rb.accepted).toHaveLength(1);
				await a.pull();
				expect(a.live("logEntry")).toHaveLength(2);
				// One counter for the user, and two distinct revisions (review of #127).
				const counters = await raw("syncCounters").find({ userId: new mongoose.Types.ObjectId(user.id) }).toArray();
				expect(counters.map((c) => c.rev)).toEqual([2]);
				expect([...new Set(a.received.map((c) => c.rev))].sort()).toEqual([1, 2]);
			}
		});
	});
});

// ------------------------------------------------------------------------------------------------------------------
// Access

describe("POST /api/sync: access", () => {
	authGuardTests("post", SYNC);

	it("403 without an Origin, or from another origin, before the session is looked at; nothing is stored", async () => {
		const user = await registerUser();
		const body = { cursor: 0, changes: [logChange(day(0), FIELD, stampAt(BASE))] };
		const none = await authed("post", SYNC, user.token).unset("Origin").send(body);
		const evil = await authed("post", SYNC, user.token).set("Origin", "https://evil.example").send(body);
		const anonymous = await api().post(SYNC).set("Origin", "https://evil.example").send(body);
		for (const res of [none, evil, anonymous]) {
			expect(res.status).toBe(403);
			expect(res.body).toEqual({ error: { code: "forbidden", message: "Cross-origin request refused" } });
		}
		expect(await raw("logEntries").countDocuments()).toBe(0);
	});

	it("takes only POST", async () => {
		const user = await registerUser();
		const res = await authed("get", SYNC, user.token);
		expect(res.status).toBe(404);
	});
});

// ------------------------------------------------------------------------------------------------------------------
// Validation

describe("POST /api/sync: validation", () => {
	const stamp = () => stampAt(BASE, 1, "0123456789abcdef");
	const send = async (body) => {
		const user = await registerUser();
		return post(user, body);
	};
	const expectBadRequest = (res) => {
		expect(res.status).toBe(400);
		expect(res.body.error.code).toBe("bad_request");
		expect(res.body.error.fields.length).toBeGreaterThan(0);
		return res.body.error.fields;
	};

	it("needs a cursor and changes", async () => {
		expect(expectBadRequest(await send({ changes: [] }))).toEqual(["cursor"]);
		expect(expectBadRequest(await send({ cursor: 0 }))).toEqual(["changes"]);
		expect(expectBadRequest(await send({}))).toEqual(["changes", "cursor"]);
	});

	it.each([
		["negative", -1],
		["fractional", 1.5],
		["a string", "0"],
		["null", null],
	])("rejects a cursor that is %s", async (_name, cursor) => {
		expect(expectBadRequest(await send({ cursor, changes: [] }))).toEqual(["cursor"]);
	});

	it("rejects an unknown top-level key", async () => {
		expect(expectBadRequest(await send({ cursor: 0, changes: [], userId: "x" }))).toEqual(["body"]);
	});

	it("rejects more than 100 changes per request, and stores nothing; 100 is fine", async () => {
		const user = await registerUser();
		const changes = Array.from({ length: SYNC_LIMITS.pushMaxChanges + 1 }, (_, i) => logChange(day(i), FIELD, stamp()));
		const res = await post(user, { cursor: 0, changes });
		expect(expectBadRequest(res)).toEqual(["changes"]);
		expect(await raw("logEntries").countDocuments()).toBe(0);
		expect((await post(user, { cursor: 0, changes: changes.slice(0, 100) })).status).toBe(200);
	});

	describe("rejects, naming a path inside the change", () => {
		const f = randomUUID();
		const program = () => programChange(randomUUID(), stamp(), programData({ fields: [fieldData(f)] }));
		const entry = () => logChange(day(0), FIELD, stamp());
		const settings = () => settingsChange(stamp());
		// [name, builds a valid change, breaks it]
		it.each([
			["an unknown key on a change", entry, (c) => (c.userId = "someone-else")],
			["an unknown key on a log entry", entry, (c) => (c.data.extra = 1)],
			["an unknown key on a program", program, (c) => (c.data.extra = 1)],
			["an unknown key on a program field", program, (c) => (c.data.fields[0].extra = 1)],
			["an unknown key on a level", program, (c) => (c.data.fields[0].levels[0].extra = 1)],
			["an unknown key on a param", program, (c) => (c.data.fields[0].params[0].extra = 1)],
			["an unknown key on settings", settings, (c) => (c.data.extra = 1)],
			["a tombstone with data", () => tombstone("program", randomUUID(), stamp()), (c) => (c.data = programData())],
			["a live change without data", entry, (c) => delete c.data],
			["deleted as a string", entry, (c) => (c.deleted = "false")],
			["a stamp with an upper-case node", entry, (c) => (c.hlc = c.hlc.toUpperCase())],
			["a short stamp", entry, (c) => (c.hlc = "123:1:ab")],
			["no stamp", entry, (c) => delete c.hlc],
			["an unknown type", entry, (c) => (c.type = "weight")],
			["a program id that is not a UUID", program, (c) => (c.id = "my-program")],
			["a settings id other than settings", settings, (c) => (c.id = "prefs")],
			["a malformed log entry id", entry, (c) => (c.id = "2024-1-1:standard-arms")],
			["an empty program name", program, (c) => (c.data.name = "  ")],
			["a program name over 100 characters", program, (c) => (c.data.name = "x".repeat(101))],
			["more than 30 fields", program, (c) => (c.data.fields = Array.from({ length: 31 }, () => fieldData()))],
			["an intensity of 11", entry, (c) => (c.data.intensity = 11)],
			["a rest of 15", entry, (c) => (c.data.rest = 15)],
			["a param value that is a string", entry, (c) => (c.data.params = { reps: "ten" })],
			["a log entry field id that is not valid", entry, (c) => (c.data.fieldId = "Bad Field!")],
			["a current program id that is a number", settings, (c) => (c.data.currentProgramId = 5)],
		])("%s", async (_name, build, breakIt) => {
			const change = build();
			breakIt(change);
			const fields = expectBadRequest(await send({ cursor: 0, changes: [change] }));
			for (const path of fields) expect(path.startsWith("changes.0")).toBe(true);
		});

		it("names the index of the failing change", async () => {
			const bad = entry();
			bad.data.intensity = 99;
			const fields = expectBadRequest(await send({ cursor: 0, changes: [entry(), program(), bad] }));
			expect(fields).toEqual(["changes.2.data.intensity"]);
		});
	});

	describe("a live log entry's id must be `<date>:<fieldId>`", () => {
		it.each([
			["another date", (c) => (c.id = logEntryId(day(1), FIELD))],
			["another field id", (c) => (c.id = logEntryId(day(0), "standard-legs"))],
			["the field id alone", (c) => (c.id = FIELD)],
		])("400 bad_request naming changes.1.id when it has %s; nothing is stored, even the valid change before it", async (_name, mutate) => {
			const user = await registerUser();
			const good = logChange(day(5), FIELD, stamp());
			const bad = logChange(day(0), FIELD, stamp());
			mutate(bad);
			const res = await post(user, { cursor: 0, changes: [good, bad] });
			expect(res.status).toBe(400);
			expect(res.body.error.code).toBe("bad_request");
			// A malformed id (the last case) fails Zod's id pattern, a well-formed one that doesn't match fails the
			// server's check: either way the one path named is the id of the second change.
			expect(res.body.error.fields).toEqual(["changes.1.id"]);
			expect(await raw("logEntries").countDocuments()).toBe(0);
			expect(await raw("syncCounters").countDocuments()).toBe(0);
		});

		it("a tombstone has no data to check: any well-formed id is accepted", async () => {
			const user = await registerUser();
			const t = tombstone("logEntry", logEntryId(day(3), FIELD), stamp());
			const res = await post(user, { cursor: 0, changes: [t] });
			expect(res.status).toBe(200);
			expect(res.body.accepted).toEqual([refOf(t)]);
		});
	});
});

// ------------------------------------------------------------------------------------------------------------------
// Push and pull

describe("POST /api/sync: push and pull", () => {
	it("an empty push on a new user: nothing, the request's cursor, and no counter is created", async () => {
		const user = await registerUser();
		const res = await post(user, { cursor: 0, changes: [] });
		expect(res.status).toBe(200);
		expect(res.body).toEqual({ accepted: [], ignored: [], changes: [], cursor: 0, more: false });
		expect(await raw("syncCounters").countDocuments()).toBe(0);
	});

	it("with nothing after the cursor, the answer's cursor is the request's", async () => {
		const user = await registerUser();
		const d = createDevice(user, { now: at(0) });
		await pushOnly(user, [logChange(day(0), FIELD, d.stamp())]);
		const res = await post(user, { cursor: 1, changes: [] });
		expect(res.body).toEqual({ accepted: [], ignored: [], changes: [], cursor: 1, more: false });
	});

	// ADR 0020: a pull reads the counter. A cursor beyond it (another account's, or from before a restore) would
	// otherwise skip every revision up to it for good (review of #127).
	it("a cursor beyond the user's counter starts again from 0", async () => {
		const user = await registerUser();
		expect((await post(user, { cursor: 41, changes: [] })).body).toEqual({ accepted: [], ignored: [], changes: [], cursor: 0, more: false });
		const d = createDevice(user, { now: at(0) });
		const change = logChange(day(0), FIELD, d.stamp());
		await pushOnly(user, [change]);
		const res = await post(user, { cursor: 41, changes: [] });
		expect(res.body.changes.map((c) => c.hlc)).toEqual([change.hlc]);
		expect(res.body.cursor).toBe(1);
	});

	it("assigns revisions in change order, and an ignored change leaves a gap", async () => {
		const user = await registerUser();
		const d = createDevice(user, { now: at(0) });
		const one = logChange(day(0), FIELD, d.stamp());
		const two = programChange(randomUUID(), d.stamp());
		const three = settingsChange(d.stamp());
		const first = await post(user, { cursor: 0, changes: [one, two, three] });
		expect(first.body.changes.map((c) => c.rev)).toEqual([1, 2, 3]);
		expect(first.body.cursor).toBe(3);

		// A duplicate (ignored) and a new change: the push reserved revisions 4 and 5, so the new one is 5.
		const four = logChange(day(1), FIELD, d.stamp());
		const second = await post(user, { cursor: 3, changes: [one, four] });
		expect(second.body.ignored).toEqual([refOf(one)]);
		expect(second.body.accepted).toEqual([refOf(four)]);
		expect(second.body.changes).toHaveLength(1);
		expect(second.body.changes[0]).toMatchObject({ id: four.id, rev: 5 });
		expect(second.body.cursor).toBe(5);
	});

	it("returns the changes merged across the three types in revision order, from any cursor", async () => {
		const user = await registerUser();
		const d = createDevice(user, { now: at(0) });
		const p = randomUUID();
		await pushOnly(user, [logChange(day(0), FIELD, d.stamp())]);
		await pushOnly(user, [programChange(p, d.stamp())]);
		await pushOnly(user, [settingsChange(d.stamp(), p)]);
		await pushOnly(user, [logChange(day(1), FIELD, d.stamp())]);
		const res = await post(user, { cursor: 0, changes: [] });
		expect(res.body.changes.map((c) => [c.rev, c.type])).toEqual([
			[1, "logEntry"],
			[2, "program"],
			[3, "settings"],
			[4, "logEntry"],
		]);
		expect(res.body.cursor).toBe(4);
		const rest = await post(user, { cursor: 2, changes: [] });
		expect(rest.body.changes.map((c) => c.rev)).toEqual([3, 4]);
	});

	it("a pulled change has exactly type, id, hlc, deleted, rev and data (no data for a tombstone), and no userId or _id", async () => {
		const user = await registerUser();
		const d = createDevice(user, { now: at(0) });
		const p = randomUUID();
		const entry = logChange(day(0), FIELD, d.stamp(), { notes: "felt good", params: { reps: 12 } });
		const res = await post(user, {
			cursor: 0,
			changes: [entry, programChange(p, d.stamp()), settingsChange(d.stamp(), p), tombstone("program", randomUUID(), d.stamp())],
		});
		expect(res.status).toBe(200);
		const [live, program, settings, dead] = res.body.changes;
		for (const change of [live, program, settings]) expect(Object.keys(change).sort()).toEqual(["data", "deleted", "hlc", "id", "rev", "type"]);
		expect(Object.keys(dead).sort()).toEqual(["deleted", "hlc", "id", "rev", "type"]);
		expect(dead.deleted).toBe(true);
		// The data comes back as it was sent.
		expect(live.data).toEqual(entry.data);
		expect(settings.data).toEqual({ currentProgramId: p });
	});

	it("two changes to one record in one request are applied in order: the second wins if newer, loses if older", async () => {
		const user = await registerUser();
		const d = createDevice(user, { now: at(0) });
		const older = logChange(day(0), FIELD, d.stamp(), { intensity: 1 });
		const newer = logChange(day(0), FIELD, d.stamp(), { intensity: 2 });

		const forward = await post(user, { cursor: 0, changes: [older, newer] });
		expect(forward.body.accepted).toEqual([refOf(older), refOf(newer)]);
		expect(forward.body.ignored).toEqual([]);
		expect(forward.body.changes).toHaveLength(1);
		expect(forward.body.changes[0]).toMatchObject({ hlc: newer.hlc, data: { intensity: 2 } });

		const other = logChange(day(1), FIELD, d.stamp(), { intensity: 3 });
		const stale = logChange(day(1), FIELD, stampAt(BASE - 5000), { intensity: 4 });
		const backward = await post(user, { cursor: 0, changes: [other, stale] });
		expect(backward.body.accepted).toEqual([refOf(other)]);
		expect(backward.body.ignored).toEqual([refOf(stale)]);
		expect(backward.body.changes.find((c) => c.id === other.id).data.intensity).toBe(3);
	});

	it("stores a tombstone without data, even over a live record", async () => {
		const user = await registerUser();
		const d = createDevice(user, { now: at(0) });
		await pushOnly(user, [logChange(day(0), FIELD, d.stamp())]);
		expect(await raw("logEntries").findOne({})).toHaveProperty("data");
		await pushOnly(user, [tombstone("logEntry", logEntryId(day(0), FIELD), d.stamp())]);
		const stored = await raw("logEntries").findOne({});
		expect(stored.deleted).toBe(true);
		expect(stored).not.toHaveProperty("data");
		const pulled = (await post(user, { cursor: 0, changes: [] })).body.changes;
		expect(pulled).toHaveLength(1);
		expect(pulled[0]).not.toHaveProperty("data");
	});

	it("stores each record as { userId (ObjectId), id, hlc, rev, deleted, data } in its own collection, with no version key", async () => {
		const user = await registerUser();
		const d = createDevice(user, { now: at(0) });
		const p = randomUUID();
		const dead = randomUUID();
		const changes = [programChange(p, d.stamp()), logChange(day(0), FIELD, d.stamp()), settingsChange(d.stamp(), p), tombstone("program", dead, d.stamp())];
		await pushOnly(user, changes);

		const find = (collection, id) => raw(collection).findOne({ id });
		const program = await find("programs", p);
		expect(Object.keys(program).sort()).toEqual(["_id", "data", "deleted", "hlc", "id", "rev", "userId"]);
		expect(program.userId).toBeInstanceOf(mongoose.Types.ObjectId);
		expect(program.userId.toString()).toBe(user.id);
		expect(program).toMatchObject({ hlc: changes[0].hlc, rev: 1, deleted: false, data: changes[0].data });
		expect(await find("logEntries", changes[1].id)).toMatchObject({ rev: 2, deleted: false, data: changes[1].data });
		expect(await find("settings", "settings")).toMatchObject({ rev: 3, deleted: false, data: { currentProgramId: p } });
		const tomb = await find("programs", dead);
		expect(Object.keys(tomb).sort()).toEqual(["_id", "deleted", "hlc", "id", "rev", "userId"]);
		expect(tomb).toMatchObject({ rev: 4, deleted: true });

		const counter = await raw("syncCounters").findOne({});
		expect(Object.keys(counter).sort()).toEqual(["_id", "rev", "userId"]);
		expect(counter.userId.toString()).toBe(user.id);
		expect(counter.rev).toBe(4);
	});
});

// ------------------------------------------------------------------------------------------------------------------
// Paging

describe("POST /api/sync: pull paging", () => {
	/** `n` log entries on distinct days from day `from`, all stamped by one device. */
	const entries = (device, n, from = 0) => Array.from({ length: n }, (_, i) => logChange(day(from + i), FIELD, device.stamp()));

	it("sends at most 500 changes with more: true, and the next page continues with no change missed or repeated", async () => {
		const user = await registerUser();
		const d = createDevice(user, { now: at(0) });
		// Mixed types, so a page boundary falls inside a merge of two collections: 300 log entries and 200 programs...
		const all = [
			...entries(d, 100, 0),
			...Array.from({ length: 100 }, () => programChange(randomUUID(), d.stamp())),
			...entries(d, 100, 100),
			...Array.from({ length: 100 }, () => programChange(randomUUID(), d.stamp())),
			...entries(d, 100, 200),
		];
		await pushOnly(user, all);

		// Exactly 500 changes fit one page: nothing is left.
		const exact = await post(user, { cursor: 0, changes: [] });
		expect(exact.body.changes).toHaveLength(SYNC_LIMITS.pullMaxChanges);
		expect(exact.body.more).toBe(false);
		expect(exact.body.cursor).toBe(500);

		// ...and 20 more programs make 520.
		const extra = Array.from({ length: 20 }, () => programChange(randomUUID(), d.stamp()));
		await pushOnly(user, extra);

		const pages = [];
		let cursor = 0;
		for (;;) {
			const res = await post(user, { cursor, changes: [] });
			expect(res.status).toBe(200);
			pages.push(res.body);
			if (!res.body.more) break;
			expect(res.body.cursor).toBeGreaterThan(cursor);
			cursor = res.body.cursor;
		}
		expect(pages).toHaveLength(2);
		expect(pages[0].changes).toHaveLength(500);
		expect(pages[0].more).toBe(true);
		expect(pages[0].cursor).toBe(500);
		expect(pages[1].changes).toHaveLength(20);
		expect(pages[1].more).toBe(false);
		expect(pages[1].cursor).toBe(520);

		const revs = pages.flatMap((p) => p.changes.map((c) => c.rev));
		expect(revs).toEqual(Array.from({ length: 520 }, (_, i) => i + 1));
		const keys = pages.flatMap((p) => p.changes.map((c) => `${c.type}:${c.id}`));
		expect(new Set(keys).size).toBe(520);
		expect(keys).toEqual([...all, ...extra].map((c) => `${c.type}:${c.id}`));

		// A device pages on its own.
		const reader = createDevice(user);
		expect(await reader.pull()).toBe(2);
		expect(reader.records.size).toBe(520);
		expect(reader.cursor).toBe(520);
	});

	it("a push whose answer has more pages returns the first page, and the next request (no changes) continues", async () => {
		const user = await registerUser();
		const d = createDevice(user, { now: at(0) });
		await pushOnly(user, entries(d, 500));
		const latest = logChange(day(600), FIELD, d.stamp());
		const res = await post(user, { cursor: 0, changes: [latest] });
		expect(res.body.accepted).toEqual([refOf(latest)]);
		expect(res.body.changes).toHaveLength(500);
		expect(res.body.more).toBe(true);
		const next = await post(user, { cursor: res.body.cursor, changes: [] });
		expect(next.body.changes.map((c) => c.id)).toEqual([latest.id]);
		expect(next.body.more).toBe(false);
	});

	it("stops a page once its serialized size passes 1 MB, always sends at least one change, and loses none", async () => {
		const user = await registerUser();
		const d = createDevice(user, { now: at(0) });
		// A program as large as the schemas allow in ASCII: about 60 kB.
		const big = (name) =>
			programChange(
				randomUUID(),
				d.stamp(),
				programData({
					name,
					description: "d".repeat(2000),
					fields: Array.from({ length: 30 }, () =>
						fieldData(randomUUID(), {
							name: "n".repeat(50),
							description: "x".repeat(1000),
							levels: Array.from({ length: 6 }, (_, i) => ({ id: `l${i}`, label: "L".repeat(30), intensity: 5, rest: 2 })),
							params: Array.from({ length: 4 }, (_, i) => ({ id: `p${i}`, label: "P".repeat(30), type: "number", default: 1 })),
						})
					),
				})
			);
		const programs = Array.from({ length: 20 }, (_, i) => big(`Big ${i}`));
		const size = (value) => Buffer.byteLength(JSON.stringify(value));
		const oneChange = size(programs[0]) + 20;
		// The test only means something if all 20 together are well past one page.
		expect(oneChange * programs.length).toBeGreaterThan(SYNC_LIMITS.pullMaxBytes + 2 * oneChange);
		for (let i = 0; i < programs.length; i += 2) await pushOnly(user, programs.slice(i, i + 2));

		const pages = [];
		let cursor = 0;
		for (;;) {
			const res = await post(user, { cursor, changes: [] });
			expect(res.status).toBe(200);
			pages.push(res.body);
			if (!res.body.more) break;
			cursor = res.body.cursor;
		}
		expect(pages.length).toBeGreaterThanOrEqual(2);
		for (const page of pages) {
			expect(page.changes.length).toBeGreaterThanOrEqual(1);
			// The page stops once it passes the limit: the last change may be the one that crossed it, so without it the
			// page is within the limit, and a page that stopped early would be more than one change short of it.
			expect(size(page.changes.slice(0, -1))).toBeLessThanOrEqual(SYNC_LIMITS.pullMaxBytes);
			if (page.more) expect(size(page.changes)).toBeGreaterThan(SYNC_LIMITS.pullMaxBytes - 2 * oneChange);
		}
		const ids = pages.flatMap((p) => p.changes.map((c) => c.id));
		expect(ids).toEqual(programs.map((p) => p.id));
		expect(pages.at(-1).cursor).toBe(20);
	});
});

// ------------------------------------------------------------------------------------------------------------------
// Limits

describe("POST /api/sync: body limit", () => {
	/** A valid log entry with `n` params: about 34 bytes each. */
	const bigEntry = (n) =>
		logChange(day(0), FIELD, stampAt(BASE), {
			params: Object.fromEntries(Array.from({ length: n }, (_, i) => [`param-${String(i).padStart(6, "0")}-xxxxxxxxxxxxxxxx`, 1])),
		});
	const size = (body) => Buffer.byteLength(JSON.stringify(body));

	it("accepts a valid change of about 200 kB (more than the global 100 kb limit)", async () => {
		const user = await registerUser();
		const body = { cursor: 0, changes: [bigEntry(6000)] };
		expect(size(body)).toBeGreaterThan(200_000);
		expect(size(body)).toBeLessThan(SYNC_LIMITS.serverBodyLimitBytes);
		const res = await post(user, body);
		expect(res.status).toBe(200);
		expect(res.body.accepted).toHaveLength(1);
		expect(res.body.changes[0].data.params).toEqual(body.changes[0].data.params);
	});

	it("413 payload_too_large for a body of 300 kB, and nothing is stored", async () => {
		const user = await registerUser();
		const body = { cursor: 0, changes: [bigEntry(9000)] };
		expect(size(body)).toBeGreaterThan(300_000);
		const res = await post(user, body);
		expect(res.status).toBe(413);
		expect(res.body).toEqual({ error: { code: "payload_too_large", message: "Request body too large" } });
		expect(await raw("logEntries").countDocuments()).toBe(0);
	});

	it("the larger limit is for this path only: 150 kB to another endpoint is still 413", async () => {
		const user = await registerUser();
		const res = await authed("post", "/api/log/create", user.token).send({ entries: [{ dateStr: "d", content: "c".repeat(150_000) }] });
		expect(res.status).toBe(413);
		expect(res.body.error.code).toBe("payload_too_large");
	});
});

// ------------------------------------------------------------------------------------------------------------------
// Per-user scoping (replaces #35)

describe("per-user scoping", () => {
	it("two users with the same program id `standard` neither see nor overwrite each other's", async () => {
		const ann = await registerUser();
		const bob = await registerUser();
		const a = createDevice(ann, { now: at(0) });
		const b = createDevice(bob, { now: at(10_000) });

		await a.push([programChange("standard", a.stamp(), programData({ name: "Ann's standard" })), settingsChange(a.stamp(), "standard")]);
		// Bob's stamp is newer than Ann's, so if records were shared across users Bob would overwrite Ann's.
		const res = await b.push([programChange("standard", b.stamp(), programData({ name: "Bob's standard" }))]);
		expect(res.accepted).toHaveLength(1);
		expect(res.ignored).toEqual([]);

		// Each pulls only their own records and revisions (counters are per user, so both start at 1).
		expect(res.changes).toHaveLength(1);
		expect(res.changes[0]).toMatchObject({ id: "standard", rev: 1, data: { name: "Bob's standard" } });
		await a.pull();
		expect(a.records.size).toBe(2);
		expect(a.get("program", "standard").data.name).toBe("Ann's standard");
		expect(b.get("settings", "settings")).toBeUndefined();

		// A tombstone from Bob doesn't touch Ann's either.
		await b.push([tombstone("program", "standard", b.stamp())]);
		await a.pull();
		expect(a.get("program", "standard")).toMatchObject({ deleted: false, data: { name: "Ann's standard" } });

		expect(await raw("programs").countDocuments({ id: "standard" })).toBe(2);
		expect(await raw("syncCounters").countDocuments()).toBe(2);
	});

	it("the user id comes from the session: a userId in the request is rejected, never used", async () => {
		const ann = await registerUser();
		const bob = await registerUser();
		const res = await post(ann, { cursor: 0, changes: [], userId: bob.id });
		expect(res.status).toBe(400);
	});
});

// ------------------------------------------------------------------------------------------------------------------
// The data model (ADR 0021; replaces #41 and #65)

describe("data model", () => {
	const records = [
		["ProgramRecord", ProgramRecord, "programs"],
		["LogEntryRecord", LogEntryRecord, "logEntries"],
		["SettingsRecord", SettingsRecord, "settings"],
	];
	const doc = (overrides = {}) => ({
		userId: new mongoose.Types.ObjectId(),
		id: "standard",
		hlc: stampAt(BASE),
		rev: 1,
		deleted: false,
		data: { anything: true },
		...overrides,
	});
	const byKey = (indexes, key) => indexes.find((i) => JSON.stringify(i.key) === JSON.stringify(key));

	it("uses the collections programs, logEntries, settings, syncCounters and publicPrograms; the old program model moved to legacyPrograms", () => {
		for (const [, Model, name] of records) expect(Model.collection.name).toBe(name);
		expect(SyncCounter.collection.name).toBe("syncCounters");
		expect(PublicProgram.collection.name).toBe("publicPrograms");
		expect(Program.collection.name).toBe("legacyPrograms");
	});

	describe.each(records)("%s", (_name, Model) => {
		it("fails with E11000 on a second record with the same { userId, id }, and allows the same id for another user (#65)", async () => {
			await Model.init();
			const userId = new mongoose.Types.ObjectId();
			await Model.create(doc({ userId }));
			await expect(Model.create(doc({ userId, rev: 2 }))).rejects.toMatchObject({ code: 11000 });
			await expect(Model.create(doc())).resolves.toBeDefined();
			expect(await Model.countDocuments()).toBe(2);
		});

		it("has the indexes { userId, id } (unique) and { userId, rev }", async () => {
			await Model.init();
			const indexes = await Model.collection.indexes();
			expect(byKey(indexes, { userId: 1, id: 1 })?.unique).toBe(true);
			expect(byKey(indexes, { userId: 1, rev: 1 })).toBeDefined();
		});

		it('strict: "throw": saving a record with an unknown top-level field throws, and nothing is stored (#41)', async () => {
			const save = async () => {
				const record = new Model({ ...doc(), isAdmin: true });
				await record.save();
			};
			await expect(save()).rejects.toThrow(/isAdmin|strict/i);
			await expect(Model.create({ ...doc(), isAdmin: true })).rejects.toThrow(/isAdmin|strict/i);
			expect(await Model.countDocuments()).toBe(0);
		});

		it.each(["userId", "id", "hlc", "rev", "deleted"])("requires %s", async (field) => {
			const incomplete = doc();
			delete incomplete[field];
			await expect(Model.create(incomplete)).rejects.toThrow();
			expect(await Model.countDocuments()).toBe(0);
		});

		it("stores a tombstone without data, and no version key", async () => {
			const { data: _data, ...tombstoneDoc } = doc({ deleted: true });
			await Model.create(tombstoneDoc);
			const stored = await Model.collection.findOne({});
			expect(stored).not.toHaveProperty("data");
			expect(stored).not.toHaveProperty("__v");
		});
	});

	describe("SyncCounter", () => {
		it("fails with E11000 on a second counter for a user", async () => {
			await SyncCounter.init();
			const userId = new mongoose.Types.ObjectId();
			await SyncCounter.create({ userId, rev: 1 });
			await expect(SyncCounter.create({ userId, rev: 2 })).rejects.toMatchObject({ code: 11000 });
			expect(await SyncCounter.countDocuments()).toBe(1);
		});

		it("is strict: an unknown field throws", async () => {
			await expect(SyncCounter.create({ userId: new mongoose.Types.ObjectId(), rev: 1, extra: 1 })).rejects.toThrow(/extra|strict/i);
		});
	});

	describe("PublicProgram", () => {
		it("has a unique id and the indexes { publishedAt: -1 } and { authorId: 1 }", async () => {
			await PublicProgram.init();
			const indexes = await PublicProgram.collection.indexes();
			expect(byKey(indexes, { id: 1 })?.unique).toBe(true);
			expect(byKey(indexes, { publishedAt: -1 })).toBeDefined();
			expect(byKey(indexes, { authorId: 1 })).toBeDefined();
			const published = { id: randomUUID(), authorId: new mongoose.Types.ObjectId(), author: "Ann", name: "N", description: "D", fields: [], publishedAt: new Date() };
			await PublicProgram.create(published);
			await expect(PublicProgram.create({ ...published, authorId: new mongoose.Types.ObjectId() })).rejects.toMatchObject({ code: 11000 });
		});
	});
});

// ------------------------------------------------------------------------------------------------------------------
// Transactions

describe("a push is one transaction", () => {
	/**
	 * Makes every write to the model's collection after the first one throw. The first write really happens, so a
	 * leftover would show that nothing was rolled back. Returns the call count and a restore function.
	 */
	function failAfterFirstWrite(Model) {
		const collection = Model.collection;
		const writes = ["insertOne", "insertMany", "updateOne", "updateMany", "replaceOne", "findOneAndUpdate", "findOneAndReplace", "bulkWrite"];
		const spies = [];
		let calls = 0;
		for (const name of writes) {
			if (typeof collection[name] !== "function") continue;
			const original = collection[name].bind(collection);
			spies.push(
				vi.spyOn(collection, name).mockImplementation((...args) => {
					calls += 1;
					if (calls >= 2) throw new Error("boom: forced failure");
					return original(...args);
				})
			);
		}
		return { calls: () => calls, restore: () => spies.forEach((spy) => spy.mockRestore()) };
	}

	it("a write that fails on the 2nd change leaves no change and no counter increment", async () => {
		const user = await registerUser();
		const d = createDevice(user, { now: at(0) });
		// One earlier push, so a counter and a record exist to be left alone.
		await pushOnly(user, [settingsChange(d.stamp())]);
		expect((await raw("syncCounters").findOne({})).rev).toBe(1);

		const changes = [0, 1, 2].map((i) => logChange(day(i), FIELD, d.stamp()));
		const failing = failAfterFirstWrite(LogEntryRecord);
		try {
			const res = await post(user, { cursor: 0, changes });
			expect(failing.calls()).toBeGreaterThanOrEqual(2);
			expect(res.status).toBe(500);
			expect(res.body).toEqual({ error: { code: "internal", message: "Something went wrong" } });
		} finally {
			failing.restore();
		}

		expect(await raw("logEntries").countDocuments()).toBe(0);
		expect((await raw("syncCounters").findOne({})).rev).toBe(1);
		expect(await raw("settings").countDocuments()).toBe(1);

		// The same push, now that nothing fails, is a clean first attempt: revisions continue from 1.
		const retry = await post(user, { cursor: 1, changes });
		expect(retry.status).toBe(200);
		expect(retry.body.accepted).toEqual(changes.map(refOf));
		expect(retry.body.changes.map((c) => c.rev)).toEqual([2, 3, 4]);
	});

	it("a failure on a new user's first push leaves no counter behind", async () => {
		const user = await registerUser();
		const d = createDevice(user, { now: at(0) });
		const changes = [0, 1].map((i) => logChange(day(i), FIELD, d.stamp()));
		const failing = failAfterFirstWrite(LogEntryRecord);
		try {
			expect((await post(user, { cursor: 0, changes })).status).toBe(500);
		} finally {
			failing.restore();
		}
		expect(await raw("syncCounters").countDocuments()).toBe(0);
		expect(await raw("logEntries").countDocuments()).toBe(0);
	});
});

// Not a test of sync: keeps the helpers honest, since every scenario above leans on them.
describe("test helpers", () => {
	it("a device's clock stamps are strictly increasing and carry its node", () => {
		const device = createDevice({ token: "" }, { node: "0123456789abcdef", now: at(0) });
		const a = device.stamp();
		const b = device.stamp();
		expect(shared.isNewer(b, a)).toBe(true);
		expect(shared.parseHlc(a).node).toBe("0123456789abcdef");
	});

	it("factories produce changes the shared schema accepts", () => {
		const stamp = stampAt(BASE);
		const changes = [
			logChange(day(0), FIELD, stamp),
			programChange(randomUUID(), stamp),
			settingsChange(stamp),
			tombstone("logEntry", logEntryId(day(0), FIELD), stamp),
		];
		for (const change of changes) expect(shared.Change.safeParse(change).success).toBe(true);
		expect(shared.SyncRequest.safeParse({ cursor: 0, changes }).success).toBe(true);
	});
});

// ------------------------------------------------------------------------------------------------------------------
// Clamped stamps (review of #127): a clamped stamp is clamped again, later, on a retry

describe("POST /api/sync: clamped stamps", () => {
	const FAST = "aaaaaaaaaaaaaaaa";

	it("a retried push of a clamped stamp is ignored: it doesn't overwrite a newer edit from another device", async () => {
		const user = await registerUser();
		const t = Date.now();
		const now = vi.spyOn(Date, "now");
		try {
			// Device A's clock is 1 hour fast.
			now.mockReturnValue(t);
			const x = logChange(day(0), FIELD, stampAt(t + 3_600_000, 0, FAST), { intensity: 1 });
			const first = await post(user, { cursor: 0, changes: [x] });
			expect(first.body.accepted).toEqual([refOf(x)]);

			// Device B pulls it, and 70 s later makes a newer edit.
			now.mockReturnValue(t + 70_000);
			const b = shared.createClock("bbbbbbbbbbbbbbbb", () => t + 70_000);
			b.receive(first.body.changes[0].hlc);
			const y = logChange(day(0), FIELD, b.tick(), { intensity: 2 });
			expect((await post(user, { cursor: 0, changes: [y] })).body.accepted).toEqual([refOf(y)]);

			// A's first answer was lost: it sends X again.
			now.mockReturnValue(t + 80_000);
			const retry = await post(user, { cursor: 0, changes: [x] });
			expect(retry.body.accepted).toEqual([]);
			expect(retry.body.ignored).toEqual([refOf(x)]);
			expect(retry.body.changes).toEqual([expect.objectContaining({ hlc: y.hlc, rev: 2, data: expect.objectContaining({ intensity: 2 }) })]);
		} finally {
			now.mockRestore();
		}
	});

	it("a retried push of a clamped stamp that was ignored stays ignored", async () => {
		const user = await registerUser();
		const t = Date.now();
		const now = vi.spyOn(Date, "now");
		try {
			now.mockReturnValue(t);
			// Stored first: a stamp at the clamp limit.
			const kept = logChange(day(0), FIELD, stampAt(t + 60_000, 5, "cccccccccccccccc"), { intensity: 1 });
			await pushOnly(user, [kept]);
			// An hour fast, but clamped below the stored stamp: ignored.
			const x = logChange(day(0), FIELD, stampAt(t + 3_600_000, 0, FAST), { intensity: 2 });
			expect((await post(user, { cursor: 0, changes: [x] })).body.ignored).toEqual([refOf(x)]);
			// Later, its clamp would pass the stored stamp; it's still the same change, so it stays ignored.
			now.mockReturnValue(t + 30_000);
			const retry = await post(user, { cursor: 0, changes: [x] });
			expect(retry.body.ignored).toEqual([refOf(x)]);
			expect(retry.body.changes).toEqual([expect.objectContaining({ hlc: kept.hlc, data: expect.objectContaining({ intensity: 1 }) })]);
		} finally {
			now.mockRestore();
		}
	});

	it("two clamped edits of one record in one request keep their order: the later sent stamp wins", async () => {
		const user = await registerUser();
		const t = Date.now();
		const now = vi.spyOn(Date, "now");
		try {
			now.mockReturnValue(t);
			// Clamped, both get the same wall time, and the older one has the larger counter.
			const older = logChange(day(0), FIELD, stampAt(t + 3_600_000, 3, FAST), { intensity: 1 });
			const newer = logChange(day(0), FIELD, stampAt(t + 3_600_005, 0, FAST), { intensity: 2 });
			const forward = await post(user, { cursor: 0, changes: [older, newer] });
			expect(forward.body.accepted).toEqual([refOf(older), refOf(newer)]);
			expect(forward.body.changes).toEqual([expect.objectContaining({ data: expect.objectContaining({ intensity: 2 }) })]);

			const other = day(1);
			const a = logChange(other, FIELD, stampAt(t + 3_600_005, 0, FAST), { intensity: 3 });
			const b = logChange(other, FIELD, stampAt(t + 3_600_000, 3, FAST), { intensity: 4 });
			const backward = await post(user, { cursor: 0, changes: [a, b] });
			expect(backward.body.accepted).toEqual([refOf(a)]);
			expect(backward.body.ignored).toEqual([refOf(b)]);
			expect(backward.body.changes.find((c) => c.id.startsWith(other)).data.intensity).toBe(3);
		} finally {
			now.mockRestore();
		}
	});

	// Review round 2 of #127: a retry of a whole request, after another device's newer edit.
	async function retryAfterNewerEdit(user, t, now, changes) {
		now.mockReturnValue(t);
		const first = await post(user, { cursor: 0, changes });
		expect(first.status).toBe(200);
		// Device B pulls, and 70 s later makes a newer edit of the same record.
		now.mockReturnValue(t + 70_000);
		const b = shared.createClock("bbbbbbbbbbbbbbbb", () => t + 70_000);
		for (const c of first.body.changes) b.receive(c.hlc);
		const y = logChange(day(0), FIELD, b.tick(), { intensity: 9 });
		expect((await post(user, { cursor: 0, changes: [y] })).body.accepted).toEqual([refOf(y)]);
		// A's answer was lost: it sends the same request again.
		now.mockReturnValue(t + 80_000);
		const retry = await post(user, { cursor: 0, changes });
		expect(retry.body.accepted).toEqual([]);
		expect(retry.body.ignored).toEqual(changes.map(refOf));
		expect(retry.body.changes).toEqual([expect.objectContaining({ hlc: y.hlc, data: expect.objectContaining({ intensity: 9 }) })]);
	}

	it("a retried request whose older clamped edit was dropped in favour of a newer one leaves a newer edit alone", async () => {
		const user = await registerUser();
		const t = Date.now();
		const now = vi.spyOn(Date, "now");
		try {
			const x2 = logChange(day(0), FIELD, stampAt(t + 3_600_005, 0, FAST), { intensity: 2 });
			const x1 = logChange(day(0), FIELD, stampAt(t + 3_600_000, 3, FAST), { intensity: 1 });
			await retryAfterNewerEdit(user, t, now, [x2, x1]);
		} finally {
			now.mockRestore();
		}
	});

	it("a retried request with 21 clamped edits of one record leaves a newer edit alone", async () => {
		const user = await registerUser();
		const t = Date.now();
		const now = vi.spyOn(Date, "now");
		try {
			const edits = Array.from({ length: 21 }, (_, i) => logChange(day(0), FIELD, stampAt(t + 3_600_000 + i, 0, FAST), { intensity: i % 10 }));
			await retryAfterNewerEdit(user, t, now, edits);
		} finally {
			now.mockRestore();
		}
	});
});
