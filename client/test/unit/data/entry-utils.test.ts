// M4 step 10 (#96): the pure helpers the tracker needs, ported from log.selectors.js (recovery level) and entry.utils.js
// (completion, details string) to the record model: an entry has ONE value per metric, keyed by the metric's id.
//
// Contract these tests fix: @/data/entry-utils.ts, all pure
//   getRecoveryLevel(date: "YYYY-MM-DD", entries: EntryData[], lookbackDays: number): { today: number; initial: number } | null
//       `entries` are one target's entries (any dates). Looks at the days 1..lookbackDays before `date` (not `date`
//       itself); an entry `i` days back with `recovery` r leaves r - i + 1 days of recovery today. The largest wins and the most
//       recent entry wins a tie; `initial` is that entry's recovery. Null when no day leaves any recovery.
//   recoveryTailDays(target, entries: EntryData[]): number     max(the levels' recovery, largest recovery among entries); 0 for none
//   getCompletion(entry: EntryData | null | undefined, target): "done" | "partial" | "planned" | null
//       null without an entry; otherwise by the target's checkbox metrics: all true "done" (also when the target has none),
//       some true "partial", none true "planned".
//   getDetailsString(entry: EntryData, target): string
//       the values of the metrics present in the entry, in the target's metric order, skipping the metric labelled "done",
//       number as is, true as "Y", false as "N", joined with "-".
import {
	getCompletion,
	getDetailsString,
	getRecoveryLevel,
	recoveryTailDays,
} from "@/data/entry-utils.ts";
import { describe, expect, it } from "vitest";

import { TARGET_X, logData, target } from "../support/builders.ts";

const entry = (date: string, recovery: number) => logData(date, TARGET_X, { recovery });

describe("getRecoveryLevel", () => {
	it("is null without entries", () => {
		expect(getRecoveryLevel("2026-12-04", [], 5)).toBeNull();
	});

	it("yesterday's entry with recovery 3 leaves 3 days of recovery today", () => {
		expect(getRecoveryLevel("2026-12-04", [entry("2026-12-03", 3)], 3)).toEqual({
			today: 3,
			initial: 3,
		});
	});

	it("the recovery shrinks by a day for every day back", () => {
		expect(getRecoveryLevel("2026-12-04", [entry("2026-12-02", 3)], 3)).toEqual({
			today: 2,
			initial: 3,
		});
		expect(getRecoveryLevel("2026-12-04", [entry("2026-12-01", 3)], 3)).toEqual({
			today: 1,
			initial: 3,
		});
	});

	it("is null once the recovery is used up", () => {
		expect(getRecoveryLevel("2026-12-04", [entry("2026-11-30", 3)], 4)).toBeNull();
	});

	it("is null for an entry without recovery", () => {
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

	it("takes the entry that leaves the most recovery", () => {
		const entries = [entry("2026-12-03", 1), entry("2026-12-01", 5)]; // 1 left from yesterday, 3 left from 3 days ago
		expect(getRecoveryLevel("2026-12-04", entries, 5)).toEqual({ today: 3, initial: 5 });
	});

	it("on a tie the most recent entry wins", () => {
		const entries = [entry("2026-12-03", 2), entry("2026-12-02", 3)]; // both leave 2
		expect(getRecoveryLevel("2026-12-04", entries, 3)).toEqual({ today: 2, initial: 2 });
	});

	it("counts calendar days across a month boundary", () => {
		expect(getRecoveryLevel("2026-03-02", [entry("2026-02-28", 3)], 3)).toEqual({
			today: 2,
			initial: 3,
		});
	});
});

describe("recoveryTailDays", () => {
	const arms = target(TARGET_X, "Arms"); // levels' recovery 0 and 2

	it("is the largest level recovery", () => {
		expect(recoveryTailDays(arms, [])).toBe(2);
	});

	it("is the largest recovery of an entry when that is more", () => {
		expect(recoveryTailDays(arms, [entry("2026-12-01", 7), entry("2026-12-02", 3)])).toBe(7);
	});

	it("is 0 for a target with no levels and no entries", () => {
		expect(recoveryTailDays(target(TARGET_X, "Binary", { levels: [] }), [])).toBe(0);
	});
});

describe("getCompletion", () => {
	const arms = target(TARGET_X, "Arms", {
		metrics: [
			{ id: "p-sets", label: "sets", type: "number", default: 3 },
			{ id: "p-a", label: "warm-up", type: "checkbox" },
			{ id: "p-b", label: "done", type: "checkbox" },
		],
	});
	const withValues = (params: Record<string, number | boolean>) =>
		logData("2026-12-04", TARGET_X, { params });

	it("is null without an entry", () => {
		expect(getCompletion(undefined, arms)).toBeNull();
		expect(getCompletion(null, arms)).toBeNull();
	});

	it("is done when every checkbox is checked, partial when some are, planned when none is", () => {
		expect(getCompletion(withValues({ "p-sets": 3, "p-a": true, "p-b": true }), arms)).toBe("done");
		expect(getCompletion(withValues({ "p-sets": 3, "p-a": true, "p-b": false }), arms)).toBe(
			"partial"
		);
		expect(getCompletion(withValues({ "p-sets": 3, "p-a": false, "p-b": false }), arms)).toBe(
			"planned"
		);
	});

	it("a checkbox missing from the entry counts as unchecked", () => {
		expect(getCompletion(withValues({ "p-sets": 3, "p-a": true }), arms)).toBe("partial");
		expect(getCompletion(withValues({}), arms)).toBe("planned");
	});

	it("quirk kept from today: with no checkbox metrics an entry counts as done", () => {
		const noBoxes = target(TARGET_X, "Run", {
			metrics: [{ id: "p-km", label: "km", type: "number" }],
		});
		expect(getCompletion(withValues({ "p-km": 5 }), noBoxes)).toBe("done");
	});
});

describe("getDetailsString", () => {
	const arms = target(TARGET_X, "Arms", {
		metrics: [
			{ id: "p-sets", label: "sets", type: "number" },
			{ id: "p-kg", label: "kg", type: "number" },
			{ id: "p-done", label: "done", type: "checkbox" },
			{ id: "p-ok", label: "ok", type: "checkbox" },
		],
	});
	const withValues = (params: Record<string, number | boolean>) =>
		logData("2026-12-04", TARGET_X, { params });

	it("joins the values of the metrics present, in the target's order, skipping 'done'", () => {
		expect(getDetailsString(withValues({ "p-kg": 20, "p-sets": 3, "p-done": true }), arms)).toBe(
			"3-20"
		);
	});

	it("maps booleans to Y and N", () => {
		expect(getDetailsString(withValues({ "p-ok": true, "p-sets": 1 }), arms)).toBe("1-Y");
		expect(getDetailsString(withValues({ "p-ok": false }), arms)).toBe("N");
	});

	it("keeps a value of 0", () => {
		expect(getDetailsString(withValues({ "p-sets": 0, "p-kg": 5 }), arms)).toBe("0-5");
	});

	it("is an empty string when nothing matches", () => {
		expect(getDetailsString(withValues({ "p-other": 1 }), arms)).toBe("");
		expect(getDetailsString(withValues({}), arms)).toBe("");
	});
});
