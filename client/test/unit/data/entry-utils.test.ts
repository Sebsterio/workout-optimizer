// M4 step 10 (#96), moved to the entry model of ADR 0032 (#161): the pure helpers the tracker needs. The recovery tail
// reads the entry's level snapshot (M-21), never the protocol's levels. The tail's precedence (T-9) is in entry-model.test.ts.
// The cell's text (formatLine, T-8's value format kept) and completion class (getCompletion) are the bridge #161 leaves
// until #162 rebuilds the cell.
//
// Contract these tests fix: @/data/entry-utils.ts, all pure
//   getRecoveryLevel(date: "YYYY-MM-DD", entries: EntryData[], lookbackDays: number): { today, initial, done } | null
//       `entries` are one target's entries (any dates). Looks at the days 1..lookbackDays before `date`; an entry `i` days
//       back with a level of recovery r leaves r - i + 1 days of recovery today. Done beats planned, then the most days left,
//       then the most recent entry; `initial` is that level's recovery. Null when the entry on `date` has a level, or when
//       no day leaves any recovery. An entry with level null casts nothing.
//   recoveryTailDays(target, entries: EntryData[]): number     max(the levels' recovery, largest level.recovery among entries); 0 for none
import {
	formatLine,
	getCompletion,
	getRecoveryLevel,
	recoveryTailDays,
} from "@/data/entry-utils.ts";
import { describe, expect, it } from "vitest";

import { TARGET_X, entryData, entryLevel, line, target } from "../support/builders.ts";

/** An entry of TARGET_X with a done level of the given recovery. */
const entry = (date: string, recovery: number, done = true) =>
	entryData(date, TARGET_X, { details: [], level: entryLevel(2, recovery, done) });

describe("getRecoveryLevel", () => {
	it("is null without entries", () => {
		expect(getRecoveryLevel("2026-12-04", [], 5)).toBeNull();
	});

	it("yesterday's entry with recovery 3 leaves 3 days of recovery today", () => {
		expect(getRecoveryLevel("2026-12-04", [entry("2026-12-03", 3)], 3)).toEqual({
			today: 3,
			initial: 3,
			done: true,
		});
	});

	it("the recovery shrinks by a day for every day back", () => {
		expect(getRecoveryLevel("2026-12-04", [entry("2026-12-02", 3)], 3)).toEqual({
			today: 2,
			initial: 3,
			done: true,
		});
		expect(getRecoveryLevel("2026-12-04", [entry("2026-12-01", 3)], 3)).toEqual({
			today: 1,
			initial: 3,
			done: true,
		});
	});

	it("is null once the recovery is used up", () => {
		expect(getRecoveryLevel("2026-12-04", [entry("2026-11-30", 3)], 4)).toBeNull();
	});

	it("is null for a level without recovery", () => {
		expect(getRecoveryLevel("2026-12-04", [entry("2026-12-03", 0)], 3)).toBeNull();
	});

	it("does not look further back than the look-back days", () => {
		expect(getRecoveryLevel("2026-12-04", [entry("2026-12-01", 14)], 2)).toBeNull();
	});

	it("T-9: ignores the level of later days, and an entry of the day itself that has no level", () => {
		const sameDayNoLevel = entryData("2026-12-04", TARGET_X, { level: null });
		expect(getRecoveryLevel("2026-12-04", [sameDayNoLevel, entry("2026-12-05", 5)], 5)).toBeNull();
		// Only the earlier tail casts
		expect(
			getRecoveryLevel(
				"2026-12-04",
				[sameDayNoLevel, entry("2026-12-05", 5), entry("2026-12-03", 2)],
				5
			)
		).toEqual({ today: 2, initial: 2, done: true });
	});

	it("T-9: a cell with its own level shows no tail", () => {
		expect(
			getRecoveryLevel("2026-12-04", [entry("2026-12-04", 5), entry("2026-12-03", 5)], 5)
		).toBeNull();
	});

	it("a planned level casts a planned tail", () => {
		expect(getRecoveryLevel("2026-12-04", [entry("2026-12-03", 3, false)], 3)).toEqual({
			today: 3,
			initial: 3,
			done: false,
		});
	});

	it("reads the entry's snapshot, whatever the levelId names", () => {
		const snapshot = entryData("2026-12-03", TARGET_X, {
			details: [],
			level: entryLevel(2, 3, true, "l-deleted"),
		});
		expect(getRecoveryLevel("2026-12-04", [snapshot], 3)).toEqual({
			today: 3,
			initial: 3,
			done: true,
		});
	});

	it("an entry with level null casts nothing", () => {
		const plain = entryData("2026-12-03", TARGET_X, { level: null });
		expect(getRecoveryLevel("2026-12-04", [plain], 3)).toBeNull();
	});

	it("takes the entry that leaves the most recovery", () => {
		const entries = [entry("2026-12-03", 1), entry("2026-12-01", 5)]; // 1 left from yesterday, 3 left from 3 days ago
		expect(getRecoveryLevel("2026-12-04", entries, 5)).toEqual({
			today: 3,
			initial: 5,
			done: true,
		});
	});

	it("on a tie the most recent entry wins", () => {
		const entries = [entry("2026-12-03", 2), entry("2026-12-02", 3)]; // both leave 2
		expect(getRecoveryLevel("2026-12-04", entries, 3)).toEqual({
			today: 2,
			initial: 2,
			done: true,
		});
	});

	it("counts calendar days across a month boundary", () => {
		expect(getRecoveryLevel("2026-03-02", [entry("2026-02-28", 3)], 3)).toEqual({
			today: 2,
			initial: 3,
			done: true,
		});
	});
});

describe("recoveryTailDays", () => {
	const arms = target(TARGET_X, "Arms"); // levels' recovery 0 and 2

	it("is the largest level recovery", () => {
		expect(recoveryTailDays(arms, [])).toBe(2);
	});

	it("is the largest recovery of an entry's level when that is more", () => {
		expect(recoveryTailDays(arms, [entry("2026-12-01", 7), entry("2026-12-02", 3)])).toBe(7);
	});

	it("is 0 for a target with no levels and no entries", () => {
		expect(recoveryTailDays(target(TARGET_X, "Binary", { levels: [] }), [])).toBe(0);
	});

	it("an entry with level null adds nothing", () => {
		const plain = entryData("2026-12-01", TARGET_X, { level: null });
		expect(recoveryTailDays(target(TARGET_X, "Binary", { levels: [] }), [plain])).toBe(0);
		expect(recoveryTailDays(arms, [plain])).toBe(2);
	});
});

describe("formatLine", () => {
	const metrics = [
		{ id: "m-sets", label: "sets", type: "number" as const, default: 3 },
		{ id: "m-reps", label: "reps", type: "number" as const, default: 10 },
		{ id: "m-warm", label: "warm", type: "checkbox" as const, default: false },
	];

	it("T-8: joins the values with a dash", () => {
		expect(
			formatLine(line(true, { "m-sets": 3, "m-reps": 10 }), { metrics: metrics.slice(0, 2) })
		).toBe("3-10");
	});

	it("T-8: shows checkboxes as Y or N", () => {
		expect(
			formatLine(line(true, { "m-sets": 3, "m-warm": true }), {
				metrics: [metrics[0]!, metrics[2]!],
			})
		).toBe("3-Y");
		expect(
			formatLine(line(true, { "m-sets": 3, "m-warm": false }), {
				metrics: [metrics[0]!, metrics[2]!],
			})
		).toBe("3-N");
	});

	it("T-8: follows the metrics' order, not the order of the line's keys", () => {
		expect(formatLine(line(true, { "m-warm": true, "m-reps": 8, "m-sets": 4 }), { metrics })).toBe(
			"4-8-Y"
		);
	});

	it("T-8: does not show the value of a removed metric", () => {
		expect(
			formatLine(line(true, { "m-sets": 4, "m-gone": 99, "m-reps": 8 }), {
				metrics: metrics.slice(0, 2),
			})
		).toBe("4-8");
		expect(formatLine(line(true, { "m-gone": 99 }), { metrics })).toBe("");
	});

	it("T-8: a plan reads like a log", () => {
		expect(
			formatLine(line(false, { "m-sets": 4, "m-reps": 8 }), { metrics: metrics.slice(0, 2) })
		).toBe("4-8");
	});
});

describe("getCompletion", () => {
	const lines = (...done: boolean[]) => done.map((d) => line(d));

	it("T-8: the text's class comes from the lines only, never from the level", () => {
		const linesDoneLevelPlanned = entryData("2026-12-04", TARGET_X, {
			details: lines(true),
			level: entryLevel(2, 1, false),
		});
		const linesPlannedLevelDone = entryData("2026-12-04", TARGET_X, {
			details: lines(false),
			level: entryLevel(2, 1, true),
		});
		expect(getCompletion(linesDoneLevelPlanned)).toBe("done");
		expect(getCompletion(linesPlannedLevelDone)).toBe("planned");
	});

	it("T-8: all lines done is done, some is partial, none is planned", () => {
		const of = (...done: boolean[]) =>
			entryData("2026-12-04", TARGET_X, { details: lines(...done), level: null });
		expect(getCompletion(of(true, true))).toBe("done");
		expect(getCompletion(of(true, false))).toBe("partial");
		expect(getCompletion(of(false, false))).toBe("planned");
	});

	it("T-8: is null without an entry, and for an entry with neither lines nor a level", () => {
		expect(getCompletion(undefined)).toBeNull();
		expect(
			getCompletion(entryData("2026-12-04", TARGET_X, { details: [], level: null, notes: "x" }))
		).toBeNull();
	});
});
