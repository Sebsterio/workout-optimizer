// M4 step 10 (#96), moved to the entry model of ADR 0032 (#161): the pure helpers the tracker needs. The recovery tail
// reads the entry's level snapshot (M-21), never the protocol's levels. The tail's precedence (T-9) is in entry-model.test.ts.
// getCompletion (Done as a checkbox metric) and getDetailsString (one value per metric) are gone: the cell's text and
// style are rebuilt on lines and levels in #162.
//
// Contract these tests fix: @/data/entry-utils.ts, all pure
//   getRecoveryLevel(date: "YYYY-MM-DD", entries: EntryData[], lookbackDays: number): { today, initial, done } | null
//       `entries` are one target's entries (any dates). Looks at the days 1..lookbackDays before `date`; an entry `i` days
//       back with a level of recovery r leaves r - i + 1 days of recovery today. Done beats planned, then the most days left,
//       then the most recent entry; `initial` is that level's recovery. Null when the entry on `date` has a level, or when
//       no day leaves any recovery. An entry with level null casts nothing.
//   recoveryTailDays(target, entries: EntryData[]): number     max(the levels' recovery, largest level.recovery among entries); 0 for none
import { getRecoveryLevel, recoveryTailDays } from "@/data/entry-utils.ts";
import { describe, expect, it } from "vitest";

import { TARGET_X, entryData, entryLevel, target } from "../support/builders.ts";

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

	it("ignores the entry of the day itself and later days", () => {
		expect(
			getRecoveryLevel("2026-12-04", [entry("2026-12-04", 5), entry("2026-12-05", 5)], 5)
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
