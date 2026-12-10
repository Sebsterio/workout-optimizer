// The text helper that cuts user text to a schema's length (client/src/utils/text.ts).
import { describe, expect, it } from "vitest";

import { truncate } from "@/utils/text.ts";

describe("truncate", () => {
	it("leaves a short text alone", () => {
		expect(truncate("abc", 5)).toBe("abc");
		expect(truncate("abc", 3)).toBe("abc");
	});

	it("cuts a long text to the length", () => {
		expect(truncate("abcdef", 4)).toBe("abcd");
	});

	it("drops an emoji the cut would leave half of, so no lone surrogate stays", () => {
		const text = "ab\u{1F600}cd"; // the emoji is the units 2 and 3
		expect(truncate(text, 3)).toBe("ab");
		expect(truncate(text, 4)).toBe("ab\u{1F600}");
		expect(truncate(text, 3).isWellFormed()).toBe(true);
	});

	it("is empty for a length of 0", () => {
		expect(truncate("\u{1F600}", 0)).toBe("");
	});
});
