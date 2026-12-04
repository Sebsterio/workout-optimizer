// The starter program (converted from the 2020 `standardProgram.js`): written on the first start and after the local
// data is cleared. Every id is fixed, so the starter is the same record on every device and its log entries stay
// attached (ADR 0021): the program id `standard`, field ids `standard-<name>`, level and param ids `<name>-…`.
import type { ProgramData } from "@workout-optimizer/shared";

export const STARTER_PROGRAM_ID = "standard";

type Field = ProgramData["fields"][number];

const levels = (name: string, rests: [number, number, number]): Field["levels"] =>
	(["Light", "Medium", "Hard"] as const).map((label, i) => ({
		id: `${name}-level-${i + 1}`,
		label,
		intensity: i + 1,
		rest: rests[i] ?? 0,
	}));

const strengthField = (name: string, description?: string): Field => ({
	id: `standard-${name}`,
	name,
	...(description ? { description } : {}),
	icon: name,
	levels: levels(name, [0, 1, 2]),
	params: [
		{ id: `${name}-sets`, label: "sets", type: "number", default: 1 },
		{ id: `${name}-reps`, label: "reps", type: "number", default: 10 },
		{ id: `${name}-kg`, label: "kg", type: "number", default: 20 },
		{ id: `${name}-done`, label: "done", type: "checkbox" },
	],
});

export const starterProgram: ProgramData = {
	name: "Standard program",
	description: "Some description bla bla bla...",
	fields: [
		{
			id: "standard-cardio",
			name: "cardio",
			icon: "cardio",
			levels: levels("cardio", [0, 0, 1]),
			params: [
				{ id: "cardio-mins", label: "mins", type: "number", default: 20 },
				{ id: "cardio-km", label: "km", type: "number", default: 2 },
				{ id: "cardio-done", label: "done", type: "checkbox" },
			],
		},
		strengthField("arms", "Exercise description here..."),
		strengthField("chest", "Exercise description here..."),
		strengthField("core"),
		strengthField("back"),
		strengthField("glutes"),
		strengthField("quads"),
		strengthField("calves"),
	],
};
