// M4 step 10 (#96): saved programs, the current program, removing, duplicating and saving a library program.
//
// Contract these tests fix:
//   @/data/programs.ts
//     saveProgram(id, data: ProgramData, database = db): Promise<void>
//     deleteProgram(id, database = db): Promise<void>          tombstone; if it was the current program, switches
//                                                              (see below) in the same transaction
//     setCurrentProgram(id, database = db): Promise<void>      writes the settings record { currentProgramId: id }
//     duplicateProgram(id, database = db): Promise<string>     the new program's id (a UUID)
//     saveLibraryProgram(pub: PublicProgram, database = db): Promise<void>
//     ensureStarter(database = db): Promise<void>
//     listSavedPrograms(database = db): Promise<SavedProgram[]> SavedProgram = ProgramData & { id }; live programs only;
//                                                              the current program first, the rest by name (localeCompare)
//     getProgram(id, database = db): Promise<SavedProgram | undefined>   undefined for a tombstone or an unknown id
//     getCurrentProgram(database = db): Promise<SavedProgram | undefined>
//   The hooks usePrograms(), useProgram(id), useCurrentProgram() are useLiveQuery wrappers of the three readers.
//   Switching rule when the current program is removed: the first of the remaining saved programs by name; with none
//   left, the starter program is written again and becomes current.
//   Current program = settings.currentProgramId; if that is unset, missing or deleted, the `standard` program.
import { db } from "@/data/db.ts";
import {
	deleteProgram,
	duplicateProgram,
	ensureStarter,
	getCurrentProgram,
	getProgram,
	listSavedPrograms,
	saveLibraryProgram,
	saveProgram,
	setCurrentProgram,
} from "@/data/programs.ts";
import { starterProgram } from "@/data/starter-program.ts";
import { ProgramData } from "@workout-optimizer/shared";
import type { PublicProgram } from "@workout-optimizer/shared";
import { describe, expect, it } from "vitest";

import { FIELD_X, FIELD_Y, ID_A, ID_B, ID_C, field, programData } from "../support/builders.ts";
import { freshDatabasePerTest } from "../support/fresh-db.ts";

freshDatabasePerTest();

const names = async () => (await listSavedPrograms()).map((p) => p.name);

describe("saved programs", () => {
	it("are the program records that aren't deleted, as the program data plus its id", async () => {
		await saveProgram(ID_A, programData("Alpha"));
		expect(await listSavedPrograms()).toEqual([{ id: ID_A, ...programData("Alpha") }]);
	});

	it("exclude tombstones", async () => {
		await saveProgram(ID_A, programData("Alpha"));
		await saveProgram(ID_B, programData("Beta"));
		await deleteProgram(ID_A);
		expect(await names()).toEqual(["Beta"]);
		expect(await db.programs.get(ID_A)).toMatchObject({ deleted: true });
	});

	it("list the current program first, then the rest by name", async () => {
		await ensureStarter();
		await saveProgram(ID_B, programData("Beta"));
		await saveProgram(ID_A, programData("Alpha"));
		expect(await names()).toEqual(["Standard program", "Alpha", "Beta"]); // the starter is current by default
		await setCurrentProgram(ID_B);
		expect(await names()).toEqual(["Beta", "Alpha", "Standard program"]);
	});

	it("getProgram gives a saved program and undefined for a tombstone or an unknown id", async () => {
		await saveProgram(ID_A, programData("Alpha"));
		expect(await getProgram(ID_A)).toEqual({ id: ID_A, ...programData("Alpha") });
		expect(await getProgram(ID_B)).toBeUndefined();
		await deleteProgram(ID_A);
		expect(await getProgram(ID_A)).toBeUndefined();
	});

	it("editing a saved program changes it in place", async () => {
		await saveProgram(ID_A, programData("Alpha"));
		await saveProgram(ID_A, { ...programData("Alpha 2"), description: "edited" });
		expect(await listSavedPrograms()).toEqual([
			{ id: ID_A, ...programData("Alpha 2"), description: "edited" },
		]);
		expect(await db.programs.count()).toBe(1);
	});
});

describe("the current program", () => {
	it("setCurrentProgram writes the settings record and queues it", async () => {
		await saveProgram(ID_A, programData("Alpha"));
		await setCurrentProgram(ID_A);
		const settings = await db.settings.get("settings");
		expect(settings).toMatchObject({
			id: "settings",
			deleted: false,
			data: { currentProgramId: ID_A },
		});
		expect((await db.outbox.get("settings:settings"))?.hlc).toBe(settings?.hlc);
		expect((await getCurrentProgram())?.id).toBe(ID_A);
	});

	it("falls back to the standard program when none is set", async () => {
		await saveProgram("standard", programData("Standard program"));
		await saveProgram(ID_A, programData("Alpha"));
		expect((await getCurrentProgram())?.id).toBe("standard");
	});

	it("falls back to the standard program when the current one has been deleted", async () => {
		await saveProgram("standard", programData("Standard program"));
		await saveProgram(ID_A, programData("Alpha"));
		await setCurrentProgram(ID_A);
		await db.programs.update(ID_A, { deleted: true, data: undefined }); // as a pulled tombstone would leave it
		expect((await getCurrentProgram())?.id).toBe("standard");
	});

	it("is undefined when nothing is saved", async () => {
		expect(await getCurrentProgram()).toBeUndefined();
	});
});

describe("removing a program", () => {
	it("a program that isn't current: the settings stay as they are", async () => {
		await ensureStarter();
		await saveProgram(ID_A, programData("Alpha"));
		const settings = await db.settings.get("settings");
		await deleteProgram(ID_A);
		expect(await db.settings.get("settings")).toEqual(settings);
		expect((await getCurrentProgram())?.id).toBe("standard");
	});

	it("the current program: switches to the first remaining one by name", async () => {
		await ensureStarter();
		await saveProgram(ID_A, programData("Alpha"));
		await saveProgram(ID_B, programData("Beta"));
		await setCurrentProgram(ID_B);
		await deleteProgram(ID_B);
		expect((await db.settings.get("settings"))?.data).toEqual({ currentProgramId: ID_A });
		expect((await getCurrentProgram())?.name).toBe("Alpha");
		expect((await db.outbox.get("settings:settings"))?.hlc).toBe(
			(await db.settings.get("settings"))?.hlc
		);
	});

	it("the starter program while it is current: switches to another saved program", async () => {
		await ensureStarter();
		await saveProgram(ID_A, programData("Alpha"));
		await deleteProgram("standard");
		expect((await db.settings.get("settings"))?.data).toEqual({ currentProgramId: ID_A });
		expect(await names()).toEqual(["Alpha"]);
	});

	it("the last program: the starter program is written again and becomes current", async () => {
		await ensureStarter();
		const before = (await db.programs.get("standard"))!;
		await deleteProgram("standard");
		const after = (await db.programs.get("standard"))!;
		expect(after.deleted).toBe(false);
		expect(after.data).toEqual(starterProgram);
		expect(after.hlc > before.hlc).toBe(true);
		expect((await db.settings.get("settings"))?.data).toEqual({ currentProgramId: "standard" });
		expect(await names()).toEqual(["Standard program"]);
	});

	it("the last program, when it isn't the starter: the starter comes back next to the tombstone", async () => {
		await saveProgram(ID_A, programData("Alpha"));
		await setCurrentProgram(ID_A);
		await deleteProgram(ID_A);
		expect(await names()).toEqual(["Standard program"]);
		expect((await getCurrentProgram())?.id).toBe("standard");
		expect(await db.programs.get(ID_A)).toMatchObject({ deleted: true });
	});
});

describe("duplicating a program", () => {
	it("makes a new program with a new id, the name plus ' (copy)' and the same field ids", async () => {
		const fields = [field(FIELD_X, "Arms"), field(FIELD_Y, "Legs")];
		await saveProgram(ID_A, programData("Alpha", fields));
		const copyId = await duplicateProgram(ID_A);
		expect(copyId).not.toBe(ID_A);
		expect(copyId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
		const copy = (await getProgram(copyId))!;
		expect(copy.name).toBe("Alpha (copy)");
		expect(copy.description).toBe("A program");
		expect(copy.fields).toEqual(fields); // ADR 0021: the same exercise keeps one history
		expect(copy.fields.map((f) => f.id)).toEqual([FIELD_X, FIELD_Y]);
	});

	it("leaves the original alone and queues the copy", async () => {
		await saveProgram(ID_A, programData("Alpha"));
		const original = await db.programs.get(ID_A);
		const copyId = await duplicateProgram(ID_A);
		expect(await db.programs.get(ID_A)).toEqual(original);
		expect(await db.outbox.get(`program:${copyId}`)).toBeDefined();
		expect(ProgramData.safeParse((await db.programs.get(copyId))?.data).success).toBe(true);
	});
});

describe("saving a library program", () => {
	const published: PublicProgram = {
		...programData("Shared", [field(FIELD_X, "Arms")]),
		id: ID_C,
		author: "Sam",
		publishedAt: "2026-12-01T10:00:00.000Z",
	};

	it("creates a program record with the library copy's id, so 'saved' means a record with that id exists", async () => {
		await saveLibraryProgram(published);
		const record = (await db.programs.get(ID_C))!;
		expect(record.deleted).toBe(false);
		expect(await getProgram(ID_C)).toMatchObject({ id: ID_C, name: "Shared" });
		expect(await db.outbox.get(`program:${ID_C}`)).toBeDefined();
	});

	it("keeps the field ids and stores only the program data (no id, author or publication time)", async () => {
		await saveLibraryProgram(published);
		const data = (await db.programs.get(ID_C))!.data!;
		expect(data.fields.map((f) => f.id)).toEqual([FIELD_X]);
		expect(Object.keys(data).sort()).toEqual(["description", "fields", "name"]);
		expect(ProgramData.safeParse(data).success).toBe(true);
	});

	it("is the user's own program afterwards: editing changes it in place, saving it again adds no second record", async () => {
		await saveLibraryProgram(published);
		await saveProgram(ID_C, programData("Shared, edited", [field(FIELD_X, "Arms")]));
		await saveLibraryProgram(published);
		expect(await db.programs.where("id").equals(ID_C).count()).toBe(1);
		expect(await db.programs.count()).toBe(1);
	});
});
