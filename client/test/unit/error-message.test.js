// The alert's text for a failure (contexts/alert.tsx); the successor of the Redux error reducer's message handling.
import { ApiError } from "@/api/call";
import { errorMessage } from "@/contexts/alert";
import { describe, expect, it } from "vitest";

describe("errorMessage", () => {
	it("reads the message of an ApiError's body", () => {
		const body = { error: { code: "not_found", message: "Nope" } };
		expect(errorMessage(new ApiError(404, body))).toBe("Nope");
	});

	it("falls back to the ApiError's generic message without a body", () => {
		expect(errorMessage(new ApiError(502))).toBe("Request failed with status 502");
	});

	it("uses a plain Error's own message", () => {
		expect(errorMessage(new TypeError("Failed to fetch"))).toBe("Failed to fetch");
	});

	it("keeps UNKNOWN_ERROR for an Error without a message", () => {
		expect(errorMessage(new Error(""))).toBe("UNKNOWN_ERROR");
	});
});
