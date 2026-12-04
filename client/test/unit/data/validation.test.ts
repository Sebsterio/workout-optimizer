// M4 step 10 (#96), review fix: every write is checked against the shared schemas first (a record the server refuses
// can't sync), so a bad save fails in the UI; and the UI's own generated names and counts stay within the schemas.
//
// Contract these tests fix:
//   saveProgram / saveLogEntry / setCurrentProgram / saveLibraryProgram reject (throw Error "That can't be saved: …")
//   when the data fails ProgramData / LogEntryData / SettingsData, and write nothing (no record, no outbox entry).
//   duplicateProgram cuts the base name so that name + " (copy)" is at most 100 characters.
//   duplicateField cuts the base name so that name + " (copy)" is at most 50, and adds nothing at 30 fields;
//   addField adds nothing at 30 fields (MAX_FIELDS).
import { db } from "@/data/db.ts";
import { saveLogEntry } from "@/data/log.ts";
import { MAX_FIELDS, addField, duplicateField } from "@/data/program-fields.ts";
import { duplicateProgram, saveProgram } from "@/data/programs.ts";
import { ProgramData } from "@workout-optimizer/shared";
import { describe, expect, it } from "vitest";

import { FIELD_X, ID_A, field, logData, programData } from "../support/builders.ts";
import { freshDatabasePerTest } from "../support/fresh-db.ts";

freshDatabasePerTest();

describe("writes are validated", () => {
	it("a program with an empty name is refused and nothing is written", async () => {
		await expect(saveProgram(ID_A, programData(""))).rejects.toThrow(/can't be saved/);
		expect(await db.programs.count()).toBe(0);
		expect(await db.outbox.count()).toBe(0);
	});

	it("a log entry with notes over 1000 characters is refused", async () => {
		const date = "2026-01-01";
		await expect(
			saveLogEntry(date, FIELD_X, logData(date, FIELD_X, { notes: "x".repeat(1001) }))
		).rejects.toThrow(/can't be saved/);
		expect(await db.logEntries.count()).toBe(0);
		expect(await db.outbox.count()).toBe(0);
	});

	it("a log entry with a non-finite value is refused", async () => {
		const date = "2026-01-01";
		await expect(
			saveLogEntry(date, FIELD_X, logData(date, FIELD_X, { params: { "p-sets": Infinity } }))
		).rejects.toThrow(/can't be saved/);
		expect(await db.logEntries.count()).toBe(0);
	});

	it("valid data is stored as before", async () => {
		await saveProgram(ID_A, programData("Alpha"));
		expect((await db.programs.get(ID_A))?.data?.name).toBe("Alpha");
	});
});

describe("generated names and counts fit the schema", () => {
	it("duplicating a program with a 100-character name gives a name of at most 100", async () => {
		await saveProgram(ID_A, programData("n".repeat(100)));
		const copyId = await duplicateProgram(ID_A);
		const name = (await db.programs.get(copyId))!.data!.name;
		expect(name.length).toBeLessThanOrEqual(100);
		expect(name.endsWith(" (copy)")).toBe(true);
	});

	it("duplicating a field with a 50-character name gives a name of at most 50", () => {
		const fields = [field(FIELD_X, "f".repeat(50))];
		const [copy] = duplicateField(fields, FIELD_X);
		expect(copy!.name.length).toBeLessThanOrEqual(50);
		expect(ProgramData.safeParse(programData("P", [copy!])).success).toBe(true);
	});

	it("duplicating or adding at 30 fields changes nothing", () => {
		const fields = Array.from({ length: MAX_FIELDS }, (_, i) =>
			field(crypto.randomUUID(), `f${i}`)
		);
		expect(duplicateField(fields, fields[0]!.id)).toEqual(fields);
		expect(addField(fields, field(FIELD_X))).toEqual(fields);
		expect(addField(fields.slice(1), field(FIELD_X))).toHaveLength(MAX_FIELDS);
	});
});
