import { describe, expect, it } from "vitest";

import {
	convertLocalEntries,
	convertLocalEntry,
	convertRemoteEntries,
	convertRemoteLog,
	getUpdatedEntries,
} from "@/state/log/log.utils";

const payload = (stats, dateStr = "2020 Jan 5", name = "Arms") => ({
	dateStr,
	field: { name },
	stats,
});

describe("getUpdatedEntries", () => {
	it("adds an entry under the day, with spaces in dateStr turned into underscores", () => {
		const state = { entries: {} };
		expect(getUpdatedEntries(state, payload({ done: true }))).toEqual({
			"2020_Jan_5": { Arms: { done: true } },
		});
	});

	it("keeps other fields of the same day and other days when adding", () => {
		const state = { entries: { "2020_Jan_5": { Legs: 1 }, "2020_Jan_6": { Legs: 2 } } };
		expect(getUpdatedEntries(state, payload(3))).toEqual({
			"2020_Jan_5": { Legs: 1, Arms: 3 },
			"2020_Jan_6": { Legs: 2 },
		});
	});

	it("replaces the stats of an existing field", () => {
		const state = { entries: { "2020_Jan_5": { Arms: 1 } } };
		expect(getUpdatedEntries(state, payload(2))).toEqual({ "2020_Jan_5": { Arms: 2 } });
	});

	it("does not mutate the input state when adding", () => {
		const day = { Arms: 1 };
		const state = { entries: { "2020_Jan_5": day } };
		const result = getUpdatedEntries(state, payload(2));
		expect(day).toEqual({ Arms: 1 });
		expect(result).not.toBe(state.entries);
		expect(result["2020_Jan_5"]).not.toBe(day);
	});

	it('removes a field when stats is "DELETE" and keeps the day if it still has fields', () => {
		const state = { entries: { "2020_Jan_5": { Arms: 1, Legs: 2 } } };
		expect(getUpdatedEntries(state, payload("DELETE"))).toEqual({ "2020_Jan_5": { Legs: 2 } });
	});

	it('removes the whole day when "DELETE" empties it', () => {
		const state = { entries: { "2020_Jan_5": { Arms: 1 }, "2020_Jan_6": { Arms: 1 } } };
		expect(getUpdatedEntries(state, payload("DELETE"))).toEqual({ "2020_Jan_6": { Arms: 1 } });
	});

	it("quirk: DELETE mutates the nested day object of the input state (only the outer map is copied)", () => {
		const day = { Arms: 1, Legs: 2 };
		const state = { entries: { "2020_Jan_5": day } };
		getUpdatedEntries(state, payload("DELETE"));
		expect(day).toEqual({ Legs: 2 });
		expect(state.entries["2020_Jan_5"]).toBe(day);
	});

	it("quirk: DELETE leaves the input's outer map intact even when the day is emptied", () => {
		const state = { entries: { "2020_Jan_5": { Arms: 1 } } };
		getUpdatedEntries(state, payload("DELETE"));
		expect(Object.keys(state.entries)).toEqual(["2020_Jan_5"]);
		expect(state.entries["2020_Jan_5"]).toEqual({});
	});

	it("throws when deleting from a day that does not exist", () => {
		expect(() => getUpdatedEntries({ entries: {} }, payload("DELETE"))).toThrow(TypeError);
	});
});

describe("convertLocalEntry", () => {
	it("turns underscores into spaces and JSON-stringifies the content", () => {
		expect(convertLocalEntry("2020_Jan_5", { Arms: { done: true } })).toEqual({
			dateStr: "2020 Jan 5",
			content: '{"Arms":{"done":true}}',
		});
	});
});

describe("convertLocalEntries", () => {
	it("converts every entry into an array", () => {
		expect(convertLocalEntries({ "2020_Jan_5": { a: 1 }, "2020_Jan_6": { b: 2 } })).toEqual([
			{ dateStr: "2020 Jan 5", content: '{"a":1}' },
			{ dateStr: "2020 Jan 6", content: '{"b":2}' },
		]);
	});

	it("returns an empty array for no entries", () => {
		expect(convertLocalEntries({})).toEqual([]);
	});
});

describe("convertRemoteEntries", () => {
	it("turns spaces into underscores and parses the content into an object keyed by day", () => {
		const remote = [
			{ dateStr: "2020 Jan 5", content: '{"a":1}' },
			{ dateStr: "2020 Jan 6", content: '{"b":2}' },
		];
		expect(convertRemoteEntries(remote)).toEqual({
			"2020_Jan_5": { a: 1 },
			"2020_Jan_6": { b: 2 },
		});
	});

	it("returns an empty object for no entries", () => {
		expect(convertRemoteEntries([])).toEqual({});
	});

	it("throws on invalid JSON content", () => {
		expect(() => convertRemoteEntries([{ dateStr: "x", content: "{" }])).toThrow(SyntaxError);
	});
});

describe("convertRemoteLog", () => {
	it("converts entries and keeps the other properties", () => {
		const remote = {
			userId: "u1",
			dateModified: "2020-01-05",
			entries: [{ dateStr: "2020 Jan 5", content: '{"a":1}' }],
		};
		expect(convertRemoteLog(remote)).toEqual({
			userId: "u1",
			dateModified: "2020-01-05",
			entries: { "2020_Jan_5": { a: 1 } },
		});
	});
});
