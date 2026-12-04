import { ApiError } from "@/api/call";
import { describe, expect, it } from "vitest";

import { getError } from "@/state/error/error.actions";
import errorReducer from "@/state/error/error.reducer";

describe("errorReducer", () => {
	it("reads the message and status of an ApiError", () => {
		const body = { error: { code: "not_found", message: "Nope" } };
		const state = errorReducer(undefined, getError(new ApiError(404, body)));
		expect(state).toMatchObject({ msg: "Nope", status: 404 });
	});

	it("falls back to the ApiError's generic message without a body", () => {
		const state = errorReducer(undefined, getError(new ApiError(502)));
		expect(state).toMatchObject({ msg: "Request failed with status 502", status: 502 });
	});

	it("keeps the UNKNOWN_ERROR branch for a plain Error", () => {
		const state = errorReducer(undefined, getError(new TypeError("Failed to fetch")));
		expect(state).toEqual({ msg: "Failed to fetch", status: null, id: "UNKNOWN_ERROR" });
	});
});
