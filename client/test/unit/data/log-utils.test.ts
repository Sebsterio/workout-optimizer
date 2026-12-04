// M4 step 10 (#96): the pure helpers the tracker needs, ported from log.selectors.js (rest level) and entry.utils.js
// (completion, details string) to the record model: a log entry has ONE value per param, keyed by the param's id.
//
// Contract these tests fix: @/data/log-utils.ts, all pure
//   getRestLevel(date: "YYYY-MM-DD", entries: LogEntryData[], lookbackDays: number): { today: number; initial: number } | null
//       `entries` are one field's entries (any dates). Looks at the days 1..lookbackDays before `date` (not `date`
//       itself); an entry `i` days back with `rest` r leaves r - i + 1 days of rest today. The largest wins and the most
//       recent entry wins a tie; `initial` is that entry's rest. Null when no day leaves any rest.
//   restLookbackDays(field, entries: LogEntryData[]): number     max(level rests, largest rest among entries); 0 for none
//   getCompletion(entry: LogEntryData | null | undefined, field): "done" | "partial" | "planned" | null
//       null without an entry; otherwise by the field's checkbox params: all true "done" (also when the field has none),
//       some true "partial", none true "planned".
//   getDetailsString(entry: LogEntryData, field): string
//       the values of the params present in the entry, in the field's param order, skipping the param labelled "done",
//       number as is, true as "Y", false as "N", joined with "-".
import {
	getCompletion,
	getDetailsString,
	getRestLevel,
	restLookbackDays,
} from "@/data/log-utils.ts";
import { describe, expect, it } from "vitest";

import { FIELD_X, field, logData } from "../support/builders.ts";

const entry = (date: string, rest: number) => logData(date, FIELD_X, { rest });

describe("getRestLevel", () => {
	it("is null without entries", () => {
		expect(getRestLevel("2026-12-04", [], 5)).toBeNull();
	});

	it("yesterday's entry with rest 3 leaves 3 days of rest today", () => {
		expect(getRestLevel("2026-12-04", [entry("2026-12-03", 3)], 3)).toEqual({
			today: 3,
			initial: 3,
		});
	});

	it("the rest shrinks by a day for every day back", () => {
		expect(getRestLevel("2026-12-04", [entry("2026-12-02", 3)], 3)).toEqual({
			today: 2,
			initial: 3,
		});
		expect(getRestLevel("2026-12-04", [entry("2026-12-01", 3)], 3)).toEqual({
			today: 1,
			initial: 3,
		});
	});

	it("is null once the rest is used up", () => {
		expect(getRestLevel("2026-12-04", [entry("2026-11-30", 3)], 4)).toBeNull();
	});

	it("is null for an entry without rest", () => {
		expect(getRestLevel("2026-12-04", [entry("2026-12-03", 0)], 3)).toBeNull();
	});

	it("does not look further back than the look-back days", () => {
		expect(getRestLevel("2026-12-04", [entry("2026-12-01", 14)], 2)).toBeNull();
	});

	it("ignores the entry of the day itself and later days", () => {
		expect(
			getRestLevel("2026-12-04", [entry("2026-12-04", 5), entry("2026-12-05", 5)], 5)
		).toBeNull();
	});

	it("takes the entry that leaves the most rest", () => {
		const entries = [entry("2026-12-03", 1), entry("2026-12-01", 5)]; // 1 left from yesterday, 3 left from 3 days ago
		expect(getRestLevel("2026-12-04", entries, 5)).toEqual({ today: 3, initial: 5 });
	});

	it("on a tie the most recent entry wins", () => {
		const entries = [entry("2026-12-03", 2), entry("2026-12-02", 3)]; // both leave 2
		expect(getRestLevel("2026-12-04", entries, 3)).toEqual({ today: 2, initial: 2 });
	});

	it("counts calendar days across a month boundary", () => {
		expect(getRestLevel("2026-03-02", [entry("2026-02-28", 3)], 3)).toEqual({
			today: 2,
			initial: 3,
		});
	});
});

describe("restLookbackDays", () => {
	const arms = field(FIELD_X, "Arms"); // level rests 0 and 2

	it("is the largest level rest", () => {
		expect(restLookbackDays(arms, [])).toBe(2);
	});

	it("is the largest rest of an entry when that is more", () => {
		expect(restLookbackDays(arms, [entry("2026-12-01", 7), entry("2026-12-02", 3)])).toBe(7);
	});

	it("is 0 for a field with no levels and no entries", () => {
		expect(restLookbackDays(field(FIELD_X, "Binary", { levels: [] }), [])).toBe(0);
	});
});

describe("getCompletion", () => {
	const arms = field(FIELD_X, "Arms", {
		params: [
			{ id: "p-sets", label: "sets", type: "number", default: 3 },
			{ id: "p-a", label: "warm-up", type: "checkbox" },
			{ id: "p-b", label: "done", type: "checkbox" },
		],
	});
	const withParams = (params: Record<string, number | boolean>) =>
		logData("2026-12-04", FIELD_X, { params });

	it("is null without an entry", () => {
		expect(getCompletion(undefined, arms)).toBeNull();
		expect(getCompletion(null, arms)).toBeNull();
	});

	it("is done when every checkbox is checked, partial when some are, planned when none is", () => {
		expect(getCompletion(withParams({ "p-sets": 3, "p-a": true, "p-b": true }), arms)).toBe("done");
		expect(getCompletion(withParams({ "p-sets": 3, "p-a": true, "p-b": false }), arms)).toBe(
			"partial"
		);
		expect(getCompletion(withParams({ "p-sets": 3, "p-a": false, "p-b": false }), arms)).toBe(
			"planned"
		);
	});

	it("a checkbox missing from the entry counts as unchecked", () => {
		expect(getCompletion(withParams({ "p-sets": 3, "p-a": true }), arms)).toBe("partial");
		expect(getCompletion(withParams({}), arms)).toBe("planned");
	});

	it("quirk kept from today: with no checkbox params an entry counts as done", () => {
		const noBoxes = field(FIELD_X, "Run", {
			params: [{ id: "p-km", label: "km", type: "number" }],
		});
		expect(getCompletion(withParams({ "p-km": 5 }), noBoxes)).toBe("done");
	});
});

describe("getDetailsString", () => {
	const arms = field(FIELD_X, "Arms", {
		params: [
			{ id: "p-sets", label: "sets", type: "number" },
			{ id: "p-kg", label: "kg", type: "number" },
			{ id: "p-done", label: "done", type: "checkbox" },
			{ id: "p-ok", label: "ok", type: "checkbox" },
		],
	});
	const withParams = (params: Record<string, number | boolean>) =>
		logData("2026-12-04", FIELD_X, { params });

	it("joins the values of the params present, in the field's order, skipping 'done'", () => {
		expect(getDetailsString(withParams({ "p-kg": 20, "p-sets": 3, "p-done": true }), arms)).toBe(
			"3-20"
		);
	});

	it("maps booleans to Y and N", () => {
		expect(getDetailsString(withParams({ "p-ok": true, "p-sets": 1 }), arms)).toBe("1-Y");
		expect(getDetailsString(withParams({ "p-ok": false }), arms)).toBe("N");
	});

	it("keeps a value of 0", () => {
		expect(getDetailsString(withParams({ "p-sets": 0, "p-kg": 5 }), arms)).toBe("0-5");
	});

	it("is an empty string when nothing matches", () => {
		expect(getDetailsString(withParams({ "p-other": 1 }), arms)).toBe("");
		expect(getDetailsString(withParams({}), arms)).toBe("");
	});
});
