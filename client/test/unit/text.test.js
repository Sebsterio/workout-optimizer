// Text helpers (client/src/utils/text.ts): cleanText keeps typed and pasted text within the records' string rule
// (ADR 0032; #162 for notes, #163 for the editors' names, descriptions and labels).
import { isCleanString } from "@workout-optimizer/shared";
import { describe, expect, it } from "vitest";

import { cleanText, truncate } from "@/utils/text";

describe("cleanText", () => {
	it("single-line text (names, labels) drops every control character, tab and line breaks included", () => {
		const cleaned = cleanText("a\tb\nc\rd\u0000e\u001ff");
		expect(cleaned).toBe("abcdef");
		expect(isCleanString(cleaned)).toBe(true);
	});

	it("multiline text (descriptions, notes) keeps line feeds and tabs, and turns CRs into line feeds", () => {
		const cleaned = cleanText("a\tb\r\nc\rd\u0007e", { multiline: true });
		expect(cleaned).toBe("a\tb\nc\nde");
		expect(isCleanString(cleaned, { multiline: true })).toBe(true);
	});

	it("drops lone surrogates and keeps whole emoji", () => {
		expect(cleanText("x\ud83dy\udca9z 💪")).toBe("xyz 💪");
	});

	it("leaves ordinary text alone", () => {
		expect(cleanText("Squats – 3×10, ünïcode")).toBe("Squats – 3×10, ünïcode");
	});
});

describe("truncate", () => {
	it("cuts without splitting an emoji", () => {
		expect(truncate("ab💪", 3)).toBe("ab");
		expect(truncate("ab💪", 4)).toBe("ab💪");
	});
});
