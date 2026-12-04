// M4 step 10 (#96): log entry ids use the user's LOCAL calendar date (not toDateString(), not UTC).
//
// Contract these tests fix: @/utils/date (named exports next to the existing default export getDateInfo)
//   toLocalDate(d: Date): string      "YYYY-MM-DD" from the local year, month and day
//   fromLocalDate(s: string): Date    local midnight of that day
// The tests build dates with the local constructor, so they pass in any time zone.
import { describe, expect, it } from "vitest";

import { fromLocalDate, toLocalDate } from "@/utils/date";

describe("toLocalDate", () => {
	it("formats the local year, month and day with zero padding", () => {
		expect(toLocalDate(new Date(2026, 11, 4))).toBe("2026-12-04");
		expect(toLocalDate(new Date(2026, 0, 5))).toBe("2026-01-05");
	});

	it("keeps the local day late in the evening and just after midnight (no UTC shift)", () => {
		expect(toLocalDate(new Date(2026, 11, 4, 23, 59, 59))).toBe("2026-12-04");
		expect(toLocalDate(new Date(2026, 11, 4, 0, 0, 1))).toBe("2026-12-04");
	});

	it("handles the end of a year and a leap day", () => {
		expect(toLocalDate(new Date(2026, 11, 31, 12))).toBe("2026-12-31");
		expect(toLocalDate(new Date(2028, 1, 29, 12))).toBe("2028-02-29");
	});
});

describe("fromLocalDate", () => {
	it("gives local midnight of that day", () => {
		const d = fromLocalDate("2026-12-04");
		expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([
			2026, 11, 4, 0, 0,
		]);
	});

	it("round-trips with toLocalDate for every day of a year, including leap days", () => {
		for (const year of [2026, 2028]) {
			for (let day = 0; day < 366; day++) {
				const d = new Date(year, 0, 1 + day, 12);
				if (d.getFullYear() !== year) break;
				const text = toLocalDate(d);
				expect(toLocalDate(fromLocalDate(text))).toBe(text);
			}
		}
	});
});
