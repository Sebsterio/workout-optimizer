import { describe, expect, it } from "vitest";

import {
	getCompletion,
	getDetailsString,
	getIntensity,
	getRestLevelStyles,
} from "@/containers/tracker/components/entry/entry.utils";
import { getConvertedLocalProgramsList } from "@/state/programs-list/programs-list.utils";
import { getConfig, getTokenConfig, isIncognito } from "@/state/utils";
import {
	duplicateArrayItem,
	extractArrayItem,
	moveArrayItem,
	removeArrayItem,
	replaceArrayItem,
} from "@/utils/array";

describe("getConvertedLocalProgramsList", () => {
	it("maps saved programs to their ids and passes dateModified through", () => {
		const getState = () => ({
			programs: { saved: [{ id: "a" }, { id: "b", fields: [] }], dateModified: "d" },
		});
		expect(getConvertedLocalProgramsList(getState)).toEqual({
			saved: ["a", "b"],
			dateModified: "d",
		});
	});
});

describe("@/state/utils", () => {
	it("getConfig returns JSON content-type headers, a fresh object each call", () => {
		expect(getConfig()).toEqual({ headers: { "Content-Type": "application/json" } });
		expect(getConfig()).not.toBe(getConfig());
	});

	it("getTokenConfig adds x-auth-token when the user has a token", () => {
		const getState = () => ({ user: { token: "t0k" } });
		expect(getTokenConfig(getState)).toEqual({
			headers: { "Content-Type": "application/json", "x-auth-token": "t0k" },
		});
	});

	it("getTokenConfig omits the header when there is no token", () => {
		const getState = () => ({ user: { token: null } });
		expect(getTokenConfig(getState)).toEqual(getConfig());
	});

	it("isIncognito reads user.isIncognito", () => {
		expect(isIncognito(() => ({ user: { isIncognito: true } }))).toBe(true);
		expect(isIncognito(() => ({ user: { isIncognito: false } }))).toBe(false);
	});
});

describe("@/utils/array", () => {
	it("replaceArrayItem replaces by identity and returns a new array", () => {
		const a = {};
		const b = {};
		const arr = [a, b];
		const result = replaceArrayItem(arr, a, "x");
		expect(result).toEqual(["x", b]);
		expect(arr).toEqual([a, b]);
	});

	it("removeArrayItem filters by identity and returns a new array", () => {
		const arr = [1, 2, 3];
		expect(removeArrayItem(arr, 2)).toEqual([1, 3]);
		expect(arr).toEqual([1, 2, 3]);
	});

	it("quirk: extractArrayItem returns [] and does not remove the item (splice(index, 0))", () => {
		const arr = [1, 2, 3];
		expect(extractArrayItem(arr, 2)).toEqual([]);
		expect(arr).toEqual([1, 2, 3]);
	});

	it("duplicateArrayItem inserts the modified item before the original, mutating and returning the array", () => {
		const arr = [1, 2, 3];
		const result = duplicateArrayItem(arr, 2, (n) => n * 10);
		expect(result).toBe(arr);
		expect(arr).toEqual([1, 20, 2, 3]);
	});

	it("moveArrayItem moves by steps, mutating and returning the array", () => {
		const arr = [1, 2, 3];
		expect(moveArrayItem(arr, 2, 1)).toBe(arr);
		expect(arr).toEqual([1, 3, 2]);
		moveArrayItem(arr, 2, -1);
		expect(arr).toEqual([1, 2, 3]);
	});

	it("moveArrayItem with 0 steps keeps the order", () => {
		const arr = [1, 2, 3];
		moveArrayItem(arr, 2, 0);
		expect(arr).toEqual([1, 2, 3]);
	});
});

describe("entry.utils", () => {
	it("getIntensity passes values below 3 through and caps the rest as the string '3'", () => {
		expect(getIntensity(0)).toBe(0);
		expect(getIntensity(2)).toBe(2);
		expect(getIntensity(3)).toBe("3");
		expect(getIntensity(7)).toBe("3");
	});

	it("getRestLevelStyles gives the CSS custom properties", () => {
		expect(getRestLevelStyles({ initial: 5, today: 2 })).toEqual({
			"--background-width-multiplier": 5,
			"--background-pos-x-multiplier": 3,
		});
	});

	it("getCompletion returns null without details", () => {
		expect(getCompletion(undefined)).toBeNull();
		expect(getCompletion(null)).toBeNull();
	});

	it("getCompletion returns done, partial or planned", () => {
		expect(getCompletion([{ done: true }, { done: true }])).toBe("done");
		expect(getCompletion([{ done: true }, { done: false }])).toBe("partial");
		expect(getCompletion([{ done: false }, {}])).toBe("planned");
	});

	it("quirk: getCompletion of an empty details array is 'done'", () => {
		expect(getCompletion([])).toBe("done");
	});

	describe("getDetailsString", () => {
		const field = {
			details: [{ label: "sets" }, { label: "note" }, { label: "done" }, { label: "ok" }],
		};

		it("joins entry values for the params present in the entry, in field order, skipping 'done'", () => {
			expect(getDetailsString({ note: "hi", sets: 3, done: true }, field)).toBe("3-hi");
		});

		it("abbreviates strings longer than 5 chars to 4 chars + '...'", () => {
			expect(getDetailsString({ note: "abcdef" }, field)).toBe("abcd...");
			expect(getDetailsString({ note: "abcde" }, field)).toBe("abcde");
		});

		it("maps booleans to Y and N", () => {
			expect(getDetailsString({ ok: true, sets: 1 }, field)).toBe("1-Y");
			expect(getDetailsString({ ok: false }, field)).toBe("N");
		});

		it("returns an empty string when nothing matches", () => {
			expect(getDetailsString({ other: 1 }, field)).toBe("");
		});
	});
});
