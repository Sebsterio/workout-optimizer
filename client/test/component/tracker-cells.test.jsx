// The tracker's rows and cells (spec: tracker.md, T-4, T-6, T-8), written before the code: expected to fail until #162
// builds the cell display (and #161 the record shapes and hidden targets the tests seed).
import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
	FUTURE,
	NOW,
	PAST,
	ROW,
	SECRET,
	SQUATS,
	STRETCH,
	TWINS,
	YOGA,
	cellWrapper,
	entryLevel,
	fixToday,
	line,
	setupTracker,
} from "./entry-support.js";

fixToday();

// The attribute of the cell, wherever the cell puts it (on the cell element or inside it)
const attrOf = (wrapper, name) =>
	(wrapper.matches(`[${name}]`) ? wrapper : wrapper.querySelector(`[${name}]`))?.getAttribute(
		name
	) ?? null;
const lines = (wrapper) => [...wrapper.querySelectorAll("[data-line]")];

describe("Tracker rows", () => {
	it.fails(
		"#162: T-4: rows are the protocol's targets in protocol order, without the hidden ones, each with an icon and a name",
		async () => {
			// The protocol lists squats, secret (hidden), stretch, yoga, plain, twins
			const { container } = await setupTracker([[NOW, SECRET.id, { notes: "of a hidden target" }]]);

			const side = container.querySelector(".tracker-column--side");
			const headers = [...side.querySelectorAll(".tracker-column__cell")];
			expect(headers.map((h) => h.textContent)).toEqual([
				"squats",
				"stretch",
				"yoga",
				"plain",
				"twins",
			]);
			for (const header of headers) expect(within(header).getByRole("img")).toBeInTheDocument();
			expect(screen.queryByText("secret")).toBeNull();

			// Every day has one cell per visible target
			expect(
				container.querySelector(".tracker-column--today").querySelectorAll(".tracker-column__cell")
			).toHaveLength(5);
			expect(container.textContent).not.toContain("of a hidden target");
		}
	);
});

describe("Tracker cells: level", () => {
	it.fails(
		"#162: T-6: a planned level and a done level look different; a cell without a level shows neither",
		async () => {
			const { container } = await setupTracker([
				[NOW, SQUATS.id, { level: entryLevel({ intensity: 2, recovery: 1, done: true }) }],
				[NOW, STRETCH.id, { level: entryLevel({ intensity: 2, recovery: 1, done: false }) }],
				[PAST, TWINS.id, { level: entryLevel({ intensity: 1, recovery: 0, done: true }) }],
				[FUTURE, TWINS.id, { level: entryLevel({ intensity: 1, recovery: 0, done: false }) }],
			]);

			expect(attrOf(cellWrapper(container, NOW, ROW.squats), "data-level")).toBe("done");
			expect(attrOf(cellWrapper(container, NOW, ROW.stretch), "data-level")).toBe("planned");
			expect(attrOf(cellWrapper(container, PAST, ROW.twins), "data-level")).toBe("done");
			expect(attrOf(cellWrapper(container, FUTURE, ROW.twins), "data-level")).toBe("planned");
			expect(attrOf(cellWrapper(container, NOW, ROW.yoga), "data-level")).toBeNull();
		}
	);

	it.fails("#162: T-6: the cell's style shows the level's intensity", async () => {
		const { container } = await setupTracker([
			[NOW, SQUATS.id, { level: entryLevel({ intensity: 1, recovery: 0, done: true }) }],
			[NOW, STRETCH.id, { level: entryLevel({ intensity: 3, recovery: 0, done: true }) }],
			[NOW, YOGA.id, { level: entryLevel({ intensity: 1, recovery: 0, done: true }) }],
		]);

		const weak = cellWrapper(container, NOW, ROW.squats);
		const strong = cellWrapper(container, NOW, ROW.stretch);
		const weakToo = cellWrapper(container, NOW, ROW.yoga);
		// The same level state, so a different look can come only from the intensity (the markup stands for the style)
		expect(attrOf(weak, "data-level")).toBe("done");
		expect(attrOf(strong, "data-level")).toBe("done");
		expect(weak.innerHTML).not.toBe(strong.innerHTML);
		expect(weak.innerHTML).toBe(weakToo.innerHTML);
	});
});

describe("Tracker cells: text", () => {
	it.fails(
		"#162: T-8: the cell shows one text line per line, values joined; logs and plans are told apart",
		async () => {
			const { container } = await setupTracker([
				[
					NOW,
					SQUATS.id,
					{
						details: [
							line({ "m-sets": 3, "m-reps": 10, "m-kg": 20 }),
							line({ "m-sets": 4, "m-reps": 8, "m-kg": 25 }, false),
						],
					},
				],
			]);

			const shown = lines(cellWrapper(container, NOW, ROW.squats));
			expect(shown.map((l) => l.textContent)).toEqual(["3-10-20", "4-8-25"]);
			expect(shown.map((l) => l.getAttribute("data-line"))).toEqual(["log", "plan"]);
		}
	);

	it.fails("#162: T-8: checkboxes show as Y or N", async () => {
		const { container } = await setupTracker([
			[
				NOW,
				STRETCH.id,
				{
					details: [line({ "m-mins": 5, "m-warm": true }), line({ "m-mins": 10, "m-warm": false })],
				},
			],
		]);
		const shown = lines(cellWrapper(container, NOW, ROW.stretch));
		expect(shown.map((l) => l.textContent)).toEqual(["5-Y", "10-N"]);
	});

	it.fails("#162: T-8: a value the line doesn't have shows as ?", async () => {
		const { container } = await setupTracker([
			[NOW, SQUATS.id, { details: [line({ "m-sets": 3, "m-kg": 20 }), line({})] }],
			[NOW, STRETCH.id, { details: [line({ "m-mins": 5 })] }],
		]);
		expect(lines(cellWrapper(container, NOW, ROW.squats)).map((l) => l.textContent)).toEqual([
			"3-?-20",
			"?-?-?",
		]);
		expect(lines(cellWrapper(container, NOW, ROW.stretch)).map((l) => l.textContent)).toEqual([
			"5-?",
		]);
	});

	it.fails("#162: T-8: at most 3 lines show, then an ellipsis", async () => {
		const five = [1, 2, 3, 4, 5].map((n) =>
			line({ "m-sets": n, "m-reps": 10, "m-kg": 20 }, n % 2 === 1)
		);
		const three = five.slice(0, 3);
		const { container } = await setupTracker([
			[NOW, SQUATS.id, { details: five }],
			[NOW, STRETCH.id, { details: [line({ "m-mins": 5, "m-warm": true })] }],
			[NOW, YOGA.id, { notes: "no lines at all" }],
			[PAST, SQUATS.id, { details: three }],
		]);

		const many = cellWrapper(container, NOW, ROW.squats);
		expect(lines(many).map((l) => l.textContent)).toEqual(["1-10-20", "2-10-20", "3-10-20"]);
		expect(lines(many).map((l) => l.getAttribute("data-line"))).toEqual(["log", "plan", "log"]);
		expect(within(many).getByText("…")).toBeVisible();

		// Exactly 3 lines: no ellipsis
		const exact = cellWrapper(container, PAST, ROW.squats);
		expect(lines(exact)).toHaveLength(3);
		expect(within(exact).queryByText("…")).toBeNull();
	});

	it.fails("#162: T-8: an entry with no lines shows no text", async () => {
		const { container } = await setupTracker([
			[
				NOW,
				YOGA.id,
				{
					level: entryLevel({ intensity: 1, recovery: 0, done: true }),
					notes: "kept out of the cell",
				},
			],
			[NOW, SQUATS.id, { details: [line({ "m-sets": 3, "m-reps": 10, "m-kg": 20 })] }],
		]);
		const empty = cellWrapper(container, NOW, ROW.yoga);
		expect(attrOf(empty, "data-level")).toBe("done"); // the entry is there
		expect(lines(empty)).toHaveLength(0);
		expect(empty.textContent).toBe("");
		// ... and a cell with a line does show text
		expect(lines(cellWrapper(container, NOW, ROW.squats))).toHaveLength(1);
	});
});
