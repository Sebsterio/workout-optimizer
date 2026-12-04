import { describe, expect, it } from "vitest";

import {
	convertLocalProgram,
	convertRemoteProgram,
	convertRemotePrograms,
	getFieldsWithNewMaxCustomRest,
	getGroupWithModifiedProgram,
	getGroupWithRemovedProgram,
	getModifiedFields,
	getStateWithModifiedSavedProgram,
	getStateWithRemovedSavedProgram,
} from "@/state/programs/programs.utils";
import { standardProgramTemplate } from "@/state/programs/standardProgram";

// Program conversion between the client (fields as an array) and the API (fields as a JSON string).
// Importing programs.utils also checks the unit project's setup: the jsconfig baseUrl aliases, the PNG imports in
// standardProgram.js and shortid, resolved from client/node_modules.

describe("convertRemoteProgram", () => {
	it('turns the string "standard" into a copy of the standard program template', () => {
		const program = convertRemoteProgram("standard");
		expect(program).toEqual(standardProgramTemplate);
		expect(program).not.toBe(standardProgramTemplate);
		expect(program.id).toBe("standard");
	});

	it("parses the fields JSON string and keeps every other property", () => {
		const remote = {
			id: "p1",
			name: "Mine",
			fields: JSON.stringify([{ name: "Arms" }]),
			userId: "u1",
		};
		expect(convertRemoteProgram(remote)).toEqual({
			id: "p1",
			name: "Mine",
			fields: [{ name: "Arms" }],
			userId: "u1",
		});
	});

	it("gives the standard template's field icons as PNG URLs", () => {
		const { fields } = convertRemoteProgram("standard");
		expect(fields[0].name).toBe("cardio");
		expect(fields[0].icon.url).toMatch(/cardio\.png$/);
	});
});

describe("convertRemotePrograms", () => {
	it("converts each program in order", () => {
		const programs = convertRemotePrograms(["standard", { id: "p1", fields: "[]" }]);
		expect(programs.map((p) => p.id)).toEqual(["standard", "p1"]);
		expect(programs[1].fields).toEqual([]);
	});
});

describe("convertLocalProgram", () => {
	it("stringifies the fields for the API", () => {
		expect(convertLocalProgram({ id: "p1", fields: [{ name: "Arms" }] })).toEqual({
			id: "p1",
			fields: '[{"name":"Arms"}]',
		});
	});
});

// ---------------------------- reducer helpers ----------------------------

const progs = () => [
	{ id: "a", name: "A" },
	{ id: "b", name: "B" },
];

describe("getGroupWithRemovedProgram / getStateWithRemovedSavedProgram", () => {
	it("filters out the program with the same id", () => {
		expect(getGroupWithRemovedProgram(progs(), { id: "a" })).toEqual([{ id: "b", name: "B" }]);
	});

	it("returns an equal copy when the id is unknown", () => {
		expect(getGroupWithRemovedProgram(progs(), { id: "z" })).toEqual(progs());
	});

	it("applies to state.saved and keeps other state", () => {
		const state = { saved: progs(), isSyncing: true };
		expect(getStateWithRemovedSavedProgram(state, { id: "b" })).toEqual({
			saved: [{ id: "a", name: "A" }],
			isSyncing: true,
		});
	});
});

describe("getGroupWithModifiedProgram / getStateWithModifiedSavedProgram", () => {
	it("merges new props into the program with the same id only", () => {
		expect(getGroupWithModifiedProgram(progs(), { id: "a" }, { name: "X", extra: 1 })).toEqual([
			{ id: "a", name: "X", extra: 1 },
			{ id: "b", name: "B" },
		]);
	});

	it("can change the id through newProps", () => {
		expect(getGroupWithModifiedProgram(progs(), { id: "a" }, { id: "c" })[0].id).toBe("c");
	});

	it("applies to state.saved and keeps other state", () => {
		const state = { saved: progs(), dateModified: 1 };
		expect(getStateWithModifiedSavedProgram(state, { id: "b" }, { name: "Y" })).toEqual({
			saved: [
				{ id: "a", name: "A" },
				{ id: "b", name: "Y" },
			],
			dateModified: 1,
		});
	});
});

describe("getModifiedFields", () => {
	const make = () => {
		const a = { name: "a" };
		const b = { name: "b" };
		const c = { name: "c" };
		return { a, b, c, fields: [a, b, c] };
	};

	it("returns a copy of the fields for an empty payload", () => {
		const { fields } = make();
		const result = getModifiedFields(fields, {});
		expect(result).toEqual(fields);
		expect(result).not.toBe(fields);
	});

	it("fieldToAdd puts the new field first without mutating the input", () => {
		const { a, b, c, fields } = make();
		const added = { name: "new" };
		expect(getModifiedFields(fields, { fieldToAdd: added })).toEqual([added, a, b, c]);
		expect(fields).toHaveLength(3);
	});

	it("fieldToDelete removes the field by identity without mutating the input", () => {
		const { a, b, c, fields } = make();
		expect(getModifiedFields(fields, { fieldToDelete: b })).toEqual([a, c]);
		expect(fields).toHaveLength(3);
	});

	it("fieldToReplace swaps oldField for newField by identity", () => {
		const { a, b, c, fields } = make();
		const newField = { name: "B2" };
		expect(getModifiedFields(fields, { fieldToReplace: { oldField: b, newField } })).toEqual([
			a,
			newField,
			c,
		]);
		expect(fields[1]).toBe(b);
	});

	it('fieldToDuplicate inserts a "(copy)" before the original and MUTATES the input array', () => {
		const { a, b, c, fields } = make();
		const result = getModifiedFields(fields, { fieldToDuplicate: b });
		expect(result).toEqual([a, { name: "b (copy)" }, b, c]);
		expect(result).toBe(fields);
		expect(fields).toHaveLength(4);
	});

	it("fieldToMove up swaps with the previous field (the input is untouched: the move runs on a copy)", () => {
		const { a, b, c, fields } = make();
		const result = getModifiedFields(fields, { fieldToMove: { field: b, direction: "up" } });
		expect(result).toEqual([b, a, c]);
		expect(fields).toEqual([a, b, c]);
	});

	it("fieldToMove down swaps with the next field", () => {
		const { a, b, c, fields } = make();
		expect(getModifiedFields(fields, { fieldToMove: { field: b, direction: "down" } })).toEqual([
			a,
			c,
			b,
		]);
	});

	it("fieldToMove with an unknown direction leaves the order unchanged", () => {
		const { fields } = make();
		const result = getModifiedFields(fields, { fieldToMove: { field: fields[1], direction: "x" } });
		expect(result).toEqual(fields);
	});

	it("moving the first field up wraps via splice(-1): it ends up before the last field", () => {
		const { a, b, c, fields } = make();
		expect(getModifiedFields(fields, { fieldToMove: { field: a, direction: "up" } })).toEqual([
			b,
			a,
			c,
		]);
	});

	it("quirk: delete uses the original fields, so it discards a same-payload add", () => {
		const { a, b, c, fields } = make();
		const added = { name: "new" };
		expect(getModifiedFields(fields, { fieldToAdd: added, fieldToDelete: a })).toEqual([b, c]);
	});

	it("quirk: duplicate uses the original fields, so it discards a same-payload add/delete", () => {
		const { a, c, fields } = make();
		const result = getModifiedFields(fields, { fieldToDelete: a, fieldToDuplicate: c });
		expect(result.map((f) => f.name)).toEqual(["a", "b", "c (copy)", "c"]);
	});

	it("replace runs after delete/duplicate on the result of those steps", () => {
		const { a, b, c, fields } = make();
		const newField = { name: "C2" };
		expect(
			getModifiedFields(fields, { fieldToDelete: a, fieldToReplace: { oldField: c, newField } })
		).toEqual([b, newField]);
	});
});

describe("getFieldsWithNewMaxCustomRest", () => {
	it("sets maxCustomRest on the matching field and mutates that field object", () => {
		const f = { name: "a" };
		const g = { name: "b" };
		const result = getFieldsWithNewMaxCustomRest([f, g], f, 30);
		expect(result).toEqual([{ name: "a", maxCustomRest: 30 }, { name: "b" }]);
		expect(result[0]).toBe(f);
		expect(f.maxCustomRest).toBe(30);
	});

	it("raises a smaller maxCustomRest", () => {
		const f = { maxCustomRest: 10 };
		getFieldsWithNewMaxCustomRest([f], f, 20);
		expect(f.maxCustomRest).toBe(20);
	});

	it("keeps a larger or equal maxCustomRest", () => {
		const f = { maxCustomRest: 20 };
		getFieldsWithNewMaxCustomRest([f], f, 20);
		getFieldsWithNewMaxCustomRest([f], f, 5);
		expect(f.maxCustomRest).toBe(20);
	});

	it("matches by identity, not by equal content", () => {
		const f = { name: "a" };
		const result = getFieldsWithNewMaxCustomRest([f], { name: "a" }, 30);
		expect(result[0].maxCustomRest).toBeUndefined();
	});
});
