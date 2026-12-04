// M4 step 10 (#96): log entries are records with the id <local date>:<fieldId>, read by date range, with the rest
// look-back derived from the entries (maxCustomRest is gone).
//
// Contract these tests fix:
//   @/data/log.ts
//     saveLogEntry(date: "YYYY-MM-DD", fieldId, data: LogEntryData | null, database = db): Promise<void>
//         id = `${date}:${fieldId}`; the row also has `date` and `fieldId` (indexes date, fieldId, [fieldId+date]);
//         null writes a tombstone (deleted: true, no data, date and fieldId kept)
//     getLogEntry(date, fieldId, database = db): Promise<LogEntryData | undefined>     undefined when missing or deleted
//     listLogEntries(fromDate, toDate, database = db): Promise<LogEntryData[]>        both dates inclusive, live entries
//         only, ordered by date and then fieldId
//     getRestLookback(field: { id, levels }, database = db): Promise<number>
//         = max(the field's level rests, the largest `rest` among the field's live entries); 0 for none.
//   Hooks (useLiveQuery wrappers): useLogEntries(fromDate, toDate), useLogEntry(date, fieldId), useRestLookback(field).
import { db } from "@/data/db.ts";
import { getLogEntry, getRestLookback, listLogEntries, saveLogEntry } from "@/data/log.ts";
import { describe, expect, it } from "vitest";

import { FIELD_X, FIELD_Y, field, logData } from "../support/builders.ts";
import { freshDatabasePerTest } from "../support/fresh-db.ts";

freshDatabasePerTest();

describe("a log entry record", () => {
	it("has the id <local date>:<fieldId> and keeps its date and fieldId as fields", async () => {
		const data = logData("2026-12-04", FIELD_X);
		await saveLogEntry("2026-12-04", FIELD_X, data);
		const rows = await db.logEntries.toArray();
		expect(rows).toHaveLength(1);
		expect(rows[0]).toMatchObject({
			id: `2026-12-04:${FIELD_X}`,
			date: "2026-12-04",
			fieldId: FIELD_X,
			deleted: false,
			data,
		});
	});

	it("is found through the date, fieldId and [fieldId+date] indexes", async () => {
		await saveLogEntry("2026-12-04", FIELD_X, logData("2026-12-04", FIELD_X));
		await saveLogEntry("2026-12-05", FIELD_Y, logData("2026-12-05", FIELD_Y));
		expect(await db.logEntries.where("date").equals("2026-12-04").count()).toBe(1);
		expect(await db.logEntries.where("fieldId").equals(FIELD_Y).count()).toBe(1);
		expect(
			await db.logEntries.where("[fieldId+date]").equals([FIELD_X, "2026-12-04"]).count()
		).toBe(1);
	});

	it("saving the same day and field again replaces the entry", async () => {
		await saveLogEntry("2026-12-04", FIELD_X, logData("2026-12-04", FIELD_X, { intensity: 1 }));
		await saveLogEntry("2026-12-04", FIELD_X, logData("2026-12-04", FIELD_X, { intensity: 3 }));
		expect(await db.logEntries.count()).toBe(1);
		expect((await getLogEntry("2026-12-04", FIELD_X))?.intensity).toBe(3);
	});

	it("the same day with another field is another entry", async () => {
		await saveLogEntry("2026-12-04", FIELD_X, logData("2026-12-04", FIELD_X));
		await saveLogEntry("2026-12-04", FIELD_Y, logData("2026-12-04", FIELD_Y));
		expect(await db.logEntries.count()).toBe(2);
	});
});

describe("getLogEntry", () => {
	it("gives the entry's data, one value per param", async () => {
		const data = logData("2026-12-04", FIELD_X, {
			params: { "p-sets": 5, "p-done": false },
			notes: "felt good",
		});
		await saveLogEntry("2026-12-04", FIELD_X, data);
		expect(await getLogEntry("2026-12-04", FIELD_X)).toEqual(data);
	});

	it("is undefined for a missing entry and for a deleted one", async () => {
		expect(await getLogEntry("2026-12-04", FIELD_X)).toBeUndefined();
		await saveLogEntry("2026-12-04", FIELD_X, logData("2026-12-04", FIELD_X));
		await saveLogEntry("2026-12-04", FIELD_X, null);
		expect(await getLogEntry("2026-12-04", FIELD_X)).toBeUndefined();
	});
});

describe("listLogEntries", () => {
	const seed = async () => {
		for (const [date, fieldId] of [
			["2026-12-05", FIELD_X],
			["2026-12-03", FIELD_Y],
			["2026-12-04", FIELD_Y],
			["2026-12-04", FIELD_X],
			["2026-11-30", FIELD_X],
			["2026-12-07", FIELD_X],
		] as const) {
			await saveLogEntry(date, fieldId, logData(date, fieldId));
		}
	};

	it("gives the entries from the first date to the last, both included, by date and then field", async () => {
		await seed();
		const list = await listLogEntries("2026-12-03", "2026-12-05");
		expect(list.map((e) => [e.date, e.fieldId])).toEqual([
			["2026-12-03", FIELD_Y],
			["2026-12-04", FIELD_X],
			["2026-12-04", FIELD_Y],
			["2026-12-05", FIELD_X],
		]);
	});

	it("leaves out deleted entries", async () => {
		await seed();
		await saveLogEntry("2026-12-04", FIELD_X, null);
		expect((await listLogEntries("2026-12-04", "2026-12-04")).map((e) => e.fieldId)).toEqual([
			FIELD_Y,
		]);
	});

	it("is empty for a range without entries", async () => {
		await seed();
		expect(await listLogEntries("2026-01-01", "2026-01-31")).toEqual([]);
	});

	it("works across a month and a year boundary", async () => {
		await saveLogEntry("2026-12-31", FIELD_X, logData("2026-12-31", FIELD_X));
		await saveLogEntry("2027-01-01", FIELD_X, logData("2027-01-01", FIELD_X));
		expect((await listLogEntries("2026-12-31", "2027-01-01")).map((e) => e.date)).toEqual([
			"2026-12-31",
			"2027-01-01",
		]);
	});
});

describe("getRestLookback: how many days back the rest display looks", () => {
	const arms = field(FIELD_X, "Arms"); // level rests 0 and 2

	it("is the largest level rest of the field when it has no entries", async () => {
		expect(await getRestLookback(arms)).toBe(2);
	});

	it("is 0 for a field without levels and without entries", async () => {
		expect(await getRestLookback(field(FIELD_X, "Binary", { levels: [] }))).toBe(0);
	});

	it("grows with a custom rest entered in a log entry of the field", async () => {
		await saveLogEntry("2026-12-01", FIELD_X, logData("2026-12-01", FIELD_X, { rest: 9 }));
		await saveLogEntry("2026-12-02", FIELD_X, logData("2026-12-02", FIELD_X, { rest: 4 }));
		expect(await getRestLookback(arms)).toBe(9);
	});

	it("stays at the level rests when every entry rests less", async () => {
		await saveLogEntry("2026-12-01", FIELD_X, logData("2026-12-01", FIELD_X, { rest: 1 }));
		expect(await getRestLookback(arms)).toBe(2);
	});

	it("ignores other fields' entries", async () => {
		await saveLogEntry("2026-12-01", FIELD_Y, logData("2026-12-01", FIELD_Y, { rest: 14 }));
		expect(await getRestLookback(arms)).toBe(2);
	});

	it("ignores deleted entries", async () => {
		await saveLogEntry("2026-12-01", FIELD_X, logData("2026-12-01", FIELD_X, { rest: 14 }));
		await saveLogEntry("2026-12-01", FIELD_X, null);
		expect(await getRestLookback(arms)).toBe(2);
	});
});
