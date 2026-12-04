// M4 step 10 (#96): signing in on a device that was never used. The starter program and the settings that the first
// start wrote carry a newer stamp than the account's own records, so pushing them would overwrite the account's current
// program and an edited starter; `dropPristineDefaults` removes them first (and the caller writes the starter again
// after the first sync if the account has no program).
//
// Contract these tests fix:
//   @/data/local-data.ts  dropPristineDefaults(database = db): Promise<void>
//     When the device holds nothing but the first start's starter program and settings (no log entry, no other
//     program, no tombstone, the starter unchanged, the settings pointing at it), removes the programs, the settings
//     and the outbox. Otherwise does nothing.
//   @/data/programs.ts    getCurrentProgram: when the settings name a missing program and the starter is gone too,
//     the first saved program by name.
import { db } from "@/data/db.ts";
import { dropPristineDefaults } from "@/data/local-data.ts";
import { saveLogEntry } from "@/data/log.ts";
import {
	deleteProgram,
	ensureStarter,
	getCurrentProgram,
	saveProgram,
	setCurrentProgram,
} from "@/data/programs.ts";
import { describe, expect, it } from "vitest";

import { FIELD_X, ID_A, ID_B, field, logData, programData } from "../support/builders.ts";
import { freshDatabasePerTest } from "../support/fresh-db.ts";

freshDatabasePerTest();

describe("dropPristineDefaults", () => {
	it("removes the starter, the settings and their outbox entries after the first start", async () => {
		await ensureStarter();
		await dropPristineDefaults();
		expect(await db.programs.count()).toBe(0);
		expect(await db.settings.count()).toBe(0);
		expect(await db.outbox.count()).toBe(0);
	});

	it("keeps the node and the clock, so later stamps still increase", async () => {
		await ensureStarter();
		const clock = (await db.meta.get("clock"))?.value;
		await dropPristineDefaults();
		expect((await db.meta.get("clock"))?.value).toBe(clock);
		expect((await db.meta.get("node"))?.value).toBeTruthy();
	});

	it("does nothing once the user added a program", async () => {
		await ensureStarter();
		await saveProgram(ID_A, programData("Alpha"));
		await dropPristineDefaults();
		expect(await db.programs.count()).toBe(2);
		expect(await db.outbox.count()).toBe(3);
	});

	it("does nothing once the starter was edited", async () => {
		await ensureStarter();
		await saveProgram("standard", programData("Standard program renamed"));
		await dropPristineDefaults();
		expect(await db.programs.count()).toBe(1);
	});

	it("does nothing once another program was made current", async () => {
		await ensureStarter();
		await saveProgram(ID_A, programData("Alpha"));
		await setCurrentProgram(ID_A);
		await deleteProgram(ID_A);
		await dropPristineDefaults(); // a tombstone is left
		expect(await db.programs.count()).toBe(2);
	});

	it("does nothing once a log entry exists", async () => {
		await ensureStarter();
		await saveLogEntry("2026-01-01", "standard-arms", logData("2026-01-01", "standard-arms"));
		await dropPristineDefaults();
		expect(await db.programs.count()).toBe(1);
	});

	it("does nothing on an empty database", async () => {
		await dropPristineDefaults();
		expect(await db.programs.count()).toBe(0);
	});
});

describe("getCurrentProgram, last fallback", () => {
	it("is the first saved program by name when the settings name a missing program and there is no starter", async () => {
		await saveProgram(ID_B, programData("Beta", [field(FIELD_X)]));
		await saveProgram(ID_A, programData("Alpha"));
		await setCurrentProgram(ID_B);
		await db.programs.update(ID_B, { deleted: true, data: undefined });
		expect((await getCurrentProgram())?.name).toBe("Alpha");
	});
});
