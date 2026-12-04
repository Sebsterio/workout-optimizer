// M4 step 10 (#96), the data layer's write path: every write stamps the record and its outbox entry in one Dexie
// transaction, and the clock (meta.clock) never goes backwards, also across two tabs on one database.
//
// Contract these tests fix (the implementer follows it):
//   @/data/db.ts       DB_NAME = "workout-optimizer"; db (the shared AppDatabase); openDatabase(name = DB_NAME) returns a NEW
//                      AppDatabase instance on that database (a second "tab"); record types ProgramRecord, LogEntryRecord,
//                      SettingsRecord, OutboxEntry. Tables: programs, logEntries, settings, outbox (key "<type>:<id>"), meta.
//   @/data/meta.ts     getNode(database = db): Promise<string> (16 hex; created once per database, race-safe),
//                      getClock(database = db): Promise<Hlc | null> (the meta.clock row), countPending(database = db).
//   @/data/programs.ts saveProgram(id, data, database = db), deleteProgram(id, database = db).
//   @/data/log.ts      saveLogEntry(date, fieldId, data | null, database = db) (null deletes).
//   Every async data-layer function takes an optional trailing `database` (default `db`). That is the only way a test can
//   write through the second tab. A write asks for persistent storage once (navigator.storage.persist, guarded).
import { db } from "@/data/db.ts";
import { saveLogEntry } from "@/data/log.ts";
import { getClock, getNode } from "@/data/meta.ts";
import { deleteProgram, saveProgram } from "@/data/programs.ts";
import { Hlc, parseHlc } from "@workout-optimizer/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FIELD_X, FIELD_Y, ID_A, ID_B, ID_C, logData, programData } from "../support/builders.ts";
import { freshDatabasePerTest, openTab } from "../support/fresh-db.ts";

const T = Date.UTC(2026, 11, 4, 12, 0, 0);

freshDatabasePerTest();

beforeEach(() => {
	// Only Date is faked: fake-indexeddb schedules with setImmediate and needs real timers.
	vi.useFakeTimers({ toFake: ["Date"] });
	vi.setSystemTime(T);
});
afterEach(() => {
	vi.useRealTimers();
});

describe("a write stamps the record and its outbox entry", () => {
	it("the record carries a valid stamp, deleted false and its data", async () => {
		await saveProgram(ID_A, programData("Mine"));
		const record = await db.programs.get(ID_A);
		expect(record?.deleted).toBe(false);
		expect(record?.data).toEqual(programData("Mine"));
		expect(Hlc.safeParse(record?.hlc).success).toBe(true);
	});

	it("the first stamp is the current time with counter 0, and the node is the database's node", async () => {
		await saveProgram(ID_A, programData());
		const { wall, counter, node } = parseHlc((await db.programs.get(ID_A))!.hlc);
		expect([wall, counter]).toEqual([T, 0]);
		expect(node).toBe(await getNode());
		expect(node).toMatch(/^[0-9a-f]{16}$/);
	});

	it("within one millisecond the counter counts on", async () => {
		await saveProgram(ID_A, programData());
		await saveProgram(ID_B, programData("Other"));
		expect(parseHlc((await db.programs.get(ID_A))!.hlc).counter).toBe(0);
		expect(parseHlc((await db.programs.get(ID_B))!.hlc).counter).toBe(1);
	});

	it("the outbox entry is keyed <type>:<id> and holds the record's stamp, no copy of the data", async () => {
		await saveProgram(ID_A, programData());
		const record = (await db.programs.get(ID_A))!;
		expect(await db.outbox.toArray()).toEqual([
			{ key: `program:${ID_A}`, type: "program", id: ID_A, hlc: record.hlc },
		]);
	});

	it("meta.clock holds the last stamp issued", async () => {
		await saveProgram(ID_A, programData());
		await saveProgram(ID_B, programData("Other"));
		expect(await getClock()).toBe((await db.programs.get(ID_B))!.hlc);
		expect((await db.meta.get("clock"))?.value).toBe(await getClock());
	});

	it("a newer write to the same record replaces its outbox entry; other records keep theirs", async () => {
		await saveProgram(ID_A, programData("v1"));
		await saveProgram(ID_B, programData("other"));
		await saveProgram(ID_A, programData("v2"));
		const entries = await db.outbox.orderBy("key").toArray();
		expect(entries.map((e) => e.key)).toEqual([`program:${ID_A}`, `program:${ID_B}`]);
		expect(entries[0]!.hlc).toBe((await db.programs.get(ID_A))!.hlc);
		expect(entries[0]!.hlc > entries[1]!.hlc).toBe(true);
	});

	it("a log entry is stamped and queued the same way", async () => {
		await saveLogEntry("2026-12-04", FIELD_X, logData("2026-12-04", FIELD_X));
		const record = (await db.logEntries.toArray())[0]!;
		expect(Hlc.safeParse(record.hlc).success).toBe(true);
		expect(await db.outbox.toArray()).toEqual([
			{
				key: `logEntry:2026-12-04:${FIELD_X}`,
				type: "logEntry",
				id: `2026-12-04:${FIELD_X}`,
				hlc: record.hlc,
			},
		]);
	});
});

describe("the node", () => {
	it("is 16 hex digits, created once and then stable", async () => {
		const first = await getNode();
		expect(first).toMatch(/^[0-9a-f]{16}$/);
		expect(await getNode()).toBe(first);
		expect((await db.meta.get("node"))?.value).toBe(first);
	});

	it("is the same for two tabs asking at the same time", async () => {
		const tab = openTab();
		const [a, b] = await Promise.all([getNode(db), getNode(tab)]);
		expect(a).toBe(b);
		expect(await db.meta.where("key").equals("node").count()).toBe(1);
	});
});

describe("stamps only increase", () => {
	it("while the system clock stands still", async () => {
		const stamps: string[] = [];
		for (let i = 0; i < 20; i++) {
			const date = `2026-12-${String(i + 1).padStart(2, "0")}`;
			await saveLogEntry(date, FIELD_X, logData(date, FIELD_X));
			stamps.push((await getClock())!);
		}
		for (let i = 1; i < stamps.length; i++) expect(stamps[i]! > stamps[i - 1]!).toBe(true);
	});

	it("when the system clock steps back", async () => {
		await saveProgram(ID_A, programData("v1"));
		const before = (await db.programs.get(ID_A))!.hlc;
		vi.setSystemTime(T - 3_600_000);
		await saveProgram(ID_A, programData("v2"));
		const after = (await db.programs.get(ID_A))!.hlc;
		expect(after > before).toBe(true);
		expect(parseHlc(after).wall).toBe(T); // keeps the last wall and counts on
	});

	it("across two Dexie instances on the same database writing alternately", async () => {
		const tab = openTab();
		const ids = [ID_A, ID_B, ID_C, "44444444-4444-4444-8444-444444444444"];
		const stamps: string[] = [];
		for (const [i, id] of ids.entries()) {
			await saveProgram(id, programData(`P${i}`), i % 2 === 0 ? db : tab);
			stamps.push((await db.programs.get(id))!.hlc);
		}
		for (let i = 1; i < stamps.length; i++) expect(stamps[i]! > stamps[i - 1]!).toBe(true);
		expect(new Set(stamps.map((s) => parseHlc(s).node)).size).toBe(1); // one node per database
	});

	it("across two tabs writing at the same time: every stamp is different and the clock ends on the largest", async () => {
		const tab = openTab();
		const writes: Promise<void>[] = [];
		for (let i = 0; i < 10; i++) {
			const date = `2026-11-${String(i + 1).padStart(2, "0")}`;
			writes.push(saveLogEntry(date, FIELD_X, logData(date, FIELD_X), db));
			writes.push(saveLogEntry(date, FIELD_Y, logData(date, FIELD_Y), tab));
		}
		await Promise.all(writes);
		const stamps = (await db.logEntries.toArray()).map((r) => r.hlc);
		expect(stamps).toHaveLength(20);
		expect(new Set(stamps).size).toBe(20);
		expect(await getClock()).toBe([...stamps].sort().at(-1));
	});
});

describe("a failing write leaves nothing behind", () => {
	const boom = () => {
		throw new Error("boom");
	};

	it("when the outbox write fails, the record and the clock are rolled back", async () => {
		await saveProgram(ID_A, programData("kept"));
		const clock = await getClock();
		db.outbox.hook("creating", boom);
		try {
			await expect(saveProgram(ID_B, programData("lost"))).rejects.toThrow();
		} finally {
			db.outbox.hook("creating").unsubscribe(boom);
		}
		expect(await db.programs.get(ID_B)).toBeUndefined();
		expect(await db.outbox.count()).toBe(1);
		expect(await getClock()).toBe(clock);
	});

	it("when the record write fails, no outbox entry and no new clock remain", async () => {
		await saveProgram(ID_A, programData("kept"));
		const clock = await getClock();
		db.programs.hook("creating", boom);
		try {
			await expect(saveProgram(ID_B, programData("lost"))).rejects.toThrow();
		} finally {
			db.programs.hook("creating").unsubscribe(boom);
		}
		expect(await db.outbox.get(`program:${ID_B}`)).toBeUndefined();
		expect(await db.outbox.count()).toBe(1);
		expect(await getClock()).toBe(clock);
	});

	it("an update that fails keeps the old record and its old outbox entry", async () => {
		await saveProgram(ID_A, programData("v1"));
		const record = await db.programs.get(ID_A);
		const entry = await db.outbox.get(`program:${ID_A}`);
		db.outbox.hook("updating", boom);
		db.outbox.hook("creating", boom);
		try {
			await expect(saveProgram(ID_A, programData("v2"))).rejects.toThrow();
		} finally {
			db.outbox.hook("updating").unsubscribe(boom);
			db.outbox.hook("creating").unsubscribe(boom);
		}
		expect(await db.programs.get(ID_A)).toEqual(record);
		expect(await db.outbox.get(`program:${ID_A}`)).toEqual(entry);
	});
});

describe("deleting keeps a tombstone", () => {
	it("a program: deleted true, no data, a newer stamp, and the outbox entry carries the tombstone's stamp", async () => {
		await saveProgram(ID_A, programData());
		const live = (await db.programs.get(ID_A))!;
		await deleteProgram(ID_A);
		const tombstone = (await db.programs.get(ID_A))!;
		expect(tombstone.deleted).toBe(true);
		expect(tombstone.data).toBeUndefined();
		expect(tombstone.hlc > live.hlc).toBe(true);
		expect((await db.outbox.get(`program:${ID_A}`))?.hlc).toBe(tombstone.hlc);
	});

	it("a log entry: null data, the date and fieldId kept for the indexes", async () => {
		await saveLogEntry("2026-12-04", FIELD_X, logData("2026-12-04", FIELD_X));
		const live = (await db.logEntries.toArray())[0]!;
		await saveLogEntry("2026-12-04", FIELD_X, null);
		const rows = await db.logEntries.toArray();
		expect(rows).toHaveLength(1);
		expect(rows[0]).toMatchObject({
			id: `2026-12-04:${FIELD_X}`,
			deleted: true,
			date: "2026-12-04",
			fieldId: FIELD_X,
		});
		expect(rows[0]!.data).toBeUndefined();
		expect(rows[0]!.hlc > live.hlc).toBe(true);
		expect((await db.outbox.get(`logEntry:2026-12-04:${FIELD_X}`))?.hlc).toBe(rows[0]!.hlc);
	});

	it("writing again after a delete brings the record back with a newer stamp", async () => {
		await saveProgram(ID_A, programData("v1"));
		await deleteProgram(ID_A);
		const tombstone = (await db.programs.get(ID_A))!;
		await saveProgram(ID_A, programData("v2"));
		const record = (await db.programs.get(ID_A))!;
		expect(record.deleted).toBe(false);
		expect(record.data?.name).toBe("v2");
		expect(record.hlc > tombstone.hlc).toBe(true);
	});
});

describe("persistent storage", () => {
	const setStorage = (value: unknown) =>
		Object.defineProperty(navigator, "storage", { value, configurable: true, writable: true });
	afterEach(() => {
		delete (navigator as unknown as { storage?: unknown }).storage;
	});

	it("is asked for once, after the first write, and never again", async () => {
		const persist = vi.fn().mockResolvedValue(true);
		setStorage({ persist });
		await saveProgram(ID_A, programData());
		await vi.waitFor(() => expect(persist).toHaveBeenCalledTimes(1));
		await vi.waitFor(async () => expect((await db.meta.get("persistAsked"))?.value).toBe(true));
		await saveProgram(ID_B, programData("Other"));
		await new Promise((resolve) => setTimeout(resolve, 20));
		expect(persist).toHaveBeenCalledTimes(1);
	});

	it("a browser without navigator.storage does not break the write", async () => {
		setStorage(undefined);
		await expect(saveProgram(ID_A, programData())).resolves.toBeUndefined();
		expect(await db.programs.get(ID_A)).toBeDefined();
	});
});

describe("two tabs editing the same record", () => {
	it("alternating writes to one program: stamps strictly increase, and the last write is what is stored and queued", async () => {
		const tab = openTab();
		const stamps: string[] = [];
		for (let i = 0; i < 6; i++) {
			const database = i % 2 === 0 ? db : tab;
			await saveProgram(ID_A, programData(`Edit ${i}`), database);
			stamps.push((await db.programs.get(ID_A))!.hlc);
		}
		for (let i = 1; i < stamps.length; i++) expect(stamps[i]! > stamps[i - 1]!).toBe(true);
		const stored = (await db.programs.get(ID_A))!;
		expect(stored.data?.name).toBe("Edit 5");
		expect((await db.outbox.get(`program:${ID_A}`))?.hlc).toBe(stored.hlc);
		expect(await db.outbox.count()).toBe(1);
	});

	it("concurrent writes from both tabs to one log entry: the stored record and the outbox agree on the later stamp", async () => {
		const tab = openTab();
		const date = "2026-01-01";
		await Promise.all([
			saveLogEntry(date, FIELD_X, logData(date, FIELD_X, { intensity: 1 }), db),
			saveLogEntry(date, FIELD_X, logData(date, FIELD_X, { intensity: 2 }), tab),
		]);
		const record = (await db.logEntries.get(`${date}:${FIELD_X}`))!;
		expect((await db.outbox.get(`logEntry:${date}:${FIELD_X}`))?.hlc).toBe(record.hlc);
		const both = await db.meta.get("clock");
		expect(both?.value).toBe(record.hlc);
	});
});
