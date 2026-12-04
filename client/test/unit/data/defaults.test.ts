// M4 step 10 (#96), review fixes: the starter program and the default settings are written with the floor stamp, so they
// never overwrite an account's own records when pushed (this replaces `dropPristineDefaults`, which only covered a device
// with nothing else on it); and getCurrentProgram's last fallback.
//
// Contract these tests fix:
//   ensureStarter (and the fallback in deleteProgram that writes the starter again) stamps the starter program and the
//   settings record with `formatHlc({ wall: 0, counter: 0, node })` for this device's node, does not advance
//   meta.clock, and still queues both in the outbox. A record that already exists (a real stamp, a tombstone) keeps
//   getting real stamps. Any real write is newer than a floor stamp.
import { db } from "@/data/db.ts";
import { clearLocalData } from "@/data/local-data.ts";
import {
	deleteProgram,
	ensureStarter,
	getCurrentProgram,
	saveProgram,
	setCurrentProgram,
} from "@/data/programs.ts";
import { formatHlc, isNewer } from "@workout-optimizer/shared";
import { describe, expect, it } from "vitest";

import { FIELD_X, ID_A, ID_B, field, programData } from "../support/builders.ts";
import { freshDatabasePerTest } from "../support/fresh-db.ts";

freshDatabasePerTest();

const node = async () => (await db.meta.get("node"))!.value as string;

describe("the default records' floor stamp", () => {
	it("the first start stamps the starter and the settings with the floor stamp, queues them and leaves the clock alone", async () => {
		await ensureStarter();
		const floor = formatHlc({ wall: 0, counter: 0, node: await node() });
		expect((await db.programs.get("standard"))?.hlc).toBe(floor);
		expect((await db.settings.get("settings"))?.hlc).toBe(floor);
		expect((await db.outbox.get("program:standard"))?.hlc).toBe(floor);
		expect((await db.outbox.get("settings:settings"))?.hlc).toBe(floor);
		expect(await db.meta.get("clock")).toBeUndefined();
	});

	it("any real edit is newer than a default", async () => {
		await ensureStarter();
		const floor = (await db.programs.get("standard"))!.hlc;
		await saveProgram(ID_A, programData("Alpha"));
		expect(isNewer((await db.programs.get(ID_A))!.hlc, floor)).toBe(true);
		await setCurrentProgram(ID_A);
		expect(isNewer((await db.settings.get("settings"))!.hlc, floor)).toBe(true);
	});

	it("editing the starter or changing the current program gives real stamps (it is a choice now)", async () => {
		await ensureStarter();
		const floor = (await db.programs.get("standard"))!.hlc;
		await saveProgram("standard", programData("Standard program", [field(FIELD_X)]));
		expect((await db.programs.get("standard"))!.hlc).not.toBe(floor);
	});

	it("clearing the local data writes the defaults again with the floor stamp of the new node", async () => {
		await ensureStarter();
		await saveProgram(ID_A, programData("Alpha"));
		await clearLocalData();
		const floor = formatHlc({ wall: 0, counter: 0, node: await node() });
		expect((await db.programs.get("standard"))?.hlc).toBe(floor);
		expect((await db.settings.get("settings"))?.hlc).toBe(floor);
	});

	it("a starter that was deleted (a real tombstone) comes back with a real stamp, not the floor", async () => {
		await ensureStarter();
		await saveProgram(ID_A, programData("Alpha"));
		await deleteProgram("standard");
		const tombstone = (await db.programs.get("standard"))!.hlc;
		await deleteProgram(ID_A); // the last program: the starter is written again
		const back = (await db.programs.get("standard"))!;
		expect(back.deleted).toBe(false);
		expect(isNewer(back.hlc, tombstone)).toBe(true);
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
