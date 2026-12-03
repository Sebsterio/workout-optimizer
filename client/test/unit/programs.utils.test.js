import { describe, expect, it } from "vitest";

import {
	convertLocalProgram,
	convertRemoteProgram,
	convertRemotePrograms,
} from "state/programs/programs.utils";
import { standardProgramTemplate } from "state/programs/standardProgram";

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
