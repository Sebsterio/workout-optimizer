// M4 step 10 (#96): the starter program is a constant with fixed ids (converted from state/programs/standardProgram.js,
// no shortid), and ensureStarter writes it on the first start.
//
// Contract these tests fix:
//   @/data/starter-program.ts  STARTER_PROGRAM_ID = "standard"; starterProgram: ProgramData (a constant; the record's
//                              data, without the id). Field ids are `standard-<letters>`, level and param ids are fixed
//                              strings (the same on every start and on every device); icon keys are strings like "arms".
//   @/data/programs.ts         ensureStarter(database = db): writes the starter program record and the settings record
//                              pointing to it, both stamped and queued, when no program is saved; otherwise does nothing.
import { db } from "@/data/db.ts";
import { ensureStarter, saveProgram } from "@/data/programs.ts";
import { STARTER_PROGRAM_ID, starterProgram } from "@/data/starter-program.ts";
import { ProgramData } from "@workout-optimizer/shared";
import { describe, expect, it, vi } from "vitest";

import { ID_A, programData } from "../support/builders.ts";
import { freshDatabasePerTest } from "../support/fresh-db.ts";

freshDatabasePerTest();

describe("the starter program constant", () => {
	it("has the fixed id standard", () => {
		expect(STARTER_PROGRAM_ID).toBe("standard");
	});

	it("is valid program data in the shared schema", () => {
		expect(ProgramData.safeParse(starterProgram).success).toBe(true);
		expect(starterProgram.name).toBe("Standard program");
	});

	it("has today's eight fields in today's order, with fixed ids standard-<letters>", () => {
		expect(starterProgram.fields.map((f) => [f.id, f.name])).toEqual([
			["standard-cardio", "cardio"],
			["standard-arms", "arms"],
			["standard-chest", "chest"],
			["standard-core", "core"],
			["standard-back", "back"],
			["standard-glutes", "glutes"],
			["standard-quads", "quads"],
			["standard-calves", "calves"],
		]);
	});

	it("keeps today's levels: Light, Medium and Hard with intensities 1 to 3; cardio rests 0-0-1 days, the others 0-1-2", () => {
		for (const f of starterProgram.fields) {
			expect(f.levels.map((l) => [l.label, l.intensity])).toEqual([
				["Light", 1],
				["Medium", 2],
				["Hard", 3],
			]);
			expect(f.levels.map((l) => l.rest)).toEqual(f.name === "cardio" ? [0, 0, 1] : [0, 1, 2]);
		}
	});

	it("keeps today's params with their defaults (details became params, defaultVal became default)", () => {
		const cardio = starterProgram.fields[0]!;
		expect(cardio.params.map((p) => [p.label, p.type, p.default])).toEqual([
			["mins", "number", 20],
			["km", "number", 2],
			["done", "checkbox", undefined],
		]);
		for (const f of starterProgram.fields.slice(1)) {
			expect(f.params.map((p) => [p.label, p.type, p.default])).toEqual([
				["sets", "number", 1],
				["reps", "number", 10],
				["kg", "number", 20],
				["done", "checkbox", undefined],
			]);
		}
	});

	it("gives every field an icon key the client's icon set can look up (the lowercase field name)", () => {
		for (const f of starterProgram.fields) expect(f.icon).toBe(f.name);
	});

	it("has unique level and param ids within each field", () => {
		for (const f of starterProgram.fields) {
			expect(new Set(f.levels.map((l) => l.id)).size).toBe(f.levels.length);
			expect(new Set(f.params.map((p) => p.id)).size).toBe(f.params.length);
		}
	});

	it("has the same ids every time the module is loaded (nothing random is generated)", async () => {
		vi.resetModules();
		const again = await import("@/data/starter-program.ts");
		expect(again.starterProgram).toEqual(starterProgram);
	});
});

describe("ensureStarter", () => {
	it("on the first start (an empty database) writes the starter program and settings pointing to it", async () => {
		await ensureStarter();
		expect(await db.programs.toArray()).toEqual([
			expect.objectContaining({ id: "standard", deleted: false, data: starterProgram }),
		]);
		expect(await db.settings.toArray()).toEqual([
			expect.objectContaining({
				id: "settings",
				deleted: false,
				data: { currentProgramId: "standard" },
			}),
		]);
	});

	it("stamps both records and queues them", async () => {
		await ensureStarter();
		const program = (await db.programs.get("standard"))!;
		const settings = (await db.settings.get("settings"))!;
		const outbox = await db.outbox.orderBy("key").toArray();
		expect(outbox).toEqual([
			{ key: "program:standard", type: "program", id: "standard", hlc: program.hlc },
			{ key: "settings:settings", type: "settings", id: "settings", hlc: settings.hlc },
		]);
	});

	it("does nothing when called again", async () => {
		await ensureStarter();
		const before = [
			await db.programs.toArray(),
			await db.settings.toArray(),
			await db.outbox.toArray(),
		];
		await ensureStarter();
		expect([
			await db.programs.toArray(),
			await db.settings.toArray(),
			await db.outbox.toArray(),
		]).toEqual(before);
	});

	it("does nothing when a program is saved", async () => {
		await saveProgram(ID_A, programData("Mine"));
		await ensureStarter();
		expect(await db.programs.get("standard")).toBeUndefined();
	});

	it("writes the starter again when every program has been deleted (only tombstones are left)", async () => {
		await saveProgram(ID_A, programData("Mine"));
		await db.programs.update(ID_A, { deleted: true, data: undefined });
		await ensureStarter();
		expect(await db.programs.get("standard")).toMatchObject({
			deleted: false,
			data: starterProgram,
		});
		expect((await db.settings.get("settings"))?.data).toEqual({ currentProgramId: "standard" });
	});

	it("brings the starter back with a newer stamp after it was deleted by a tombstone", async () => {
		await ensureStarter();
		await db.programs.update("standard", { deleted: true, data: undefined }); // as a pulled tombstone would leave it
		const tombstone = (await db.programs.get("standard"))!;
		await ensureStarter();
		const record = (await db.programs.get("standard"))!;
		expect(record.deleted).toBe(false);
		expect(record.hlc > tombstone.hlc).toBe(true);
	});
});
