// M4 step 10 (#96): edits of a program's field list, ported from getModifiedFields (programs.utils.js) to the record
// model. Fields are matched by id, not by object identity, and nothing is mutated (today's duplicate mutated its input).
//
// Contract these tests fix: @/data/program-fields.ts, all pure, all return a new array
//   addField(fields, field)                        the new field goes first
//   replaceField(fields, fieldId, newField)        swaps the field with that id in place
//   deleteField(fields, fieldId)
//   duplicateField(fields, fieldId)                inserts a copy BEFORE the original: name + " (copy)", a new id from
//                                                  crypto.randomUUID(); levels and params are kept as they are
//   moveField(fields, fieldId, "up" | "down")      swaps with the previous or next field; at either end, no change
//   An unknown id leaves the order unchanged (a copy of the list).
import {
	addField,
	deleteField,
	duplicateField,
	moveField,
	replaceField,
} from "@/data/program-fields.ts";
import { describe, expect, it } from "vitest";

import { field } from "../support/builders.ts";

const make = () => {
	const a = field("standard-a", "a");
	const b = field("standard-b", "b");
	const c = field("standard-c", "c");
	return { a, b, c, fields: [a, b, c] };
};
const ids = (fields: { id: string }[]) => fields.map((f) => f.id);

describe("addField", () => {
	it("puts the new field first without touching the input", () => {
		const { a, b, c, fields } = make();
		const added = field("standard-new", "new");
		expect(addField(fields, added)).toEqual([added, a, b, c]);
		expect(fields).toEqual([a, b, c]);
	});
});

describe("deleteField", () => {
	it("removes the field with that id without touching the input", () => {
		const { a, c, fields } = make();
		expect(deleteField(fields, "standard-b")).toEqual([a, c]);
		expect(fields).toHaveLength(3);
	});

	it("matches by id: an equal copy of the field (another object) is found", () => {
		const { a, c, fields } = make();
		expect(deleteField(fields, { ...fields[1]! }.id)).toEqual([a, c]);
	});

	it("an unknown id leaves the fields as they are, as a new array", () => {
		const { fields } = make();
		const result = deleteField(fields, "standard-zzz");
		expect(result).toEqual(fields);
		expect(result).not.toBe(fields);
	});
});

describe("replaceField", () => {
	it("swaps the field with that id for the new one, in place", () => {
		const { a, b, c, fields } = make();
		const edited = { ...b, name: "B2" };
		expect(replaceField(fields, "standard-b", edited)).toEqual([a, edited, c]);
		expect(fields[1]).toBe(b);
	});

	it("an unknown id leaves the fields as they are", () => {
		const { fields } = make();
		expect(replaceField(fields, "standard-zzz", field("standard-new"))).toEqual(fields);
	});
});

describe("duplicateField", () => {
	it("inserts a copy before the original, named 'x (copy)', with a new id, and leaves the input alone", () => {
		const { a, b, c, fields } = make();
		const result = duplicateField(fields, "standard-b");
		expect(result).toHaveLength(4);
		expect(result[0]).toBe(a);
		expect(result[2]).toBe(b);
		expect(result[3]).toBe(c);
		const copy = result[1]!;
		expect(copy.name).toBe("b (copy)");
		expect(copy.id).not.toBe(b.id);
		expect(copy.id).toMatch(
			/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
		);
		expect({ ...copy, id: b.id, name: b.name }).toEqual(b); // levels, params, icon, description carried over
		expect(fields).toEqual([a, b, c]);
	});

	it("two copies get different ids", () => {
		const { fields } = make();
		const once = duplicateField(fields, "standard-b");
		const twice = duplicateField(once, "standard-b");
		expect(new Set(ids(twice)).size).toBe(5);
	});

	it("an unknown id leaves the fields as they are", () => {
		const { fields } = make();
		expect(duplicateField(fields, "standard-zzz")).toEqual(fields);
	});
});

describe("moveField", () => {
	it("up swaps with the previous field (the input is untouched)", () => {
		const { a, b, c, fields } = make();
		expect(moveField(fields, "standard-b", "up")).toEqual([b, a, c]);
		expect(fields).toEqual([a, b, c]);
	});

	it("down swaps with the next field", () => {
		const { a, b, c, fields } = make();
		expect(moveField(fields, "standard-b", "down")).toEqual([a, c, b]);
	});

	it("moving the first field up, or the last one down, changes nothing (today's code wrapped around)", () => {
		const { fields } = make();
		expect(moveField(fields, "standard-a", "up")).toEqual(fields);
		expect(moveField(fields, "standard-c", "down")).toEqual(fields);
	});

	it("an unknown id leaves the order unchanged", () => {
		const { fields } = make();
		expect(moveField(fields, "standard-zzz", "up")).toEqual(fields);
	});
});
