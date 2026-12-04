import { ApiError, call, isApiError } from "@/api/call";
import { endpoints } from "@workout-optimizer/shared";
import { afterEach, describe, expect, it, vi } from "vitest";

const stub = (response) => {
	const fn = vi.fn(() => Promise.resolve(response));
	vi.stubGlobal("fetch", fn);
	return fn;
};

afterEach(() => vi.unstubAllGlobals());

describe("call", () => {
	it("encodes path params", async () => {
		const fn = stub(new Response(null, { status: 200 }));
		await call(endpoints.deleteProgram, { params: { id: "a/b c" } });
		expect(fn.mock.calls[0][0]).toBe("/api/programs/a%2Fb%20c");
		expect(fn.mock.calls[0][1].method).toBe("DELETE");
	});

	it.each(["", ".", ".."])(
		"refuses the path param %j, which would collapse the URL to another endpoint",
		async (id) => {
			const fn = stub(new Response(null, { status: 200 }));
			await expect(call(endpoints.deleteProgram, { params: { id } })).rejects.toThrow(
				/Invalid path parameter "id"/
			);
			expect(fn).not.toHaveBeenCalled();
		}
	);

	it("throws when a path param is missing", async () => {
		const fn = stub(new Response(null, { status: 200 }));
		await expect(call(endpoints.deleteProgram, {})).rejects.toThrow(/Missing path parameter "id"/);
		expect(fn).not.toHaveBeenCalled();
	});

	it("sends a JSON body with the content-type header and same-origin credentials", async () => {
		const fn = stub(new Response(null, { status: 200 }));
		await call(endpoints.syncLog, { body: { dateModifiedLocal: "x" } });
		const [url, init] = fn.mock.calls[0];
		expect(url).toBe("/api/log/sync");
		expect(init.method).toBe("POST");
		expect(init.headers["Content-Type"]).toBe("application/json");
		expect(JSON.parse(init.body)).toEqual({ dateModifiedLocal: "x" });
		expect(init.credentials).toBe("same-origin");
	});

	it("sends no content-type or body when there is none", async () => {
		const fn = stub(new Response(null, { status: 200 }));
		await call(endpoints.deleteLog);
		const init = fn.mock.calls[0][1];
		expect(init.body).toBeUndefined();
		expect(init.headers["Content-Type"]).toBeUndefined();
	});

	it("sends no x-auth-token: the session is a cookie", async () => {
		const fn = stub(new Response(null, { status: 200 }));
		await call(endpoints.deleteLog, { token: "tok" });
		expect(fn.mock.calls[0][1].headers["x-auth-token"]).toBeUndefined();
	});

	it("appends a query string when one is given", async () => {
		const fn = stub(new Response(null, { status: 200 }));
		await call(endpoints.health, { query: { a: "1 2", b: "x" } });
		expect(fn.mock.calls[0][0]).toBe("/api/health?a=1+2&b=x");
	});

	it("returns undefined for 204", async () => {
		stub(new Response(null, { status: 204 }));
		expect(await call(endpoints.syncLog, { body: {} })).toBeUndefined();
	});

	it("returns undefined for an empty 200", async () => {
		stub(new Response("", { status: 200 }));
		expect(await call(endpoints.deleteLog)).toBeUndefined();
	});

	it("returns the parsed JSON of a 200", async () => {
		stub(Response.json({ status: "ok" }));
		expect(await call(endpoints.health)).toEqual({ status: "ok" });
	});

	it("throws an ApiError with status, body and message for a 4xx with an ErrorBody", async () => {
		const body = { error: { code: "unauthorized", message: "Sign in first" } };
		stub(Response.json(body, { status: 401 }));
		const err = await call(endpoints.deleteLog).catch((e) => e);
		expect(err).toBeInstanceOf(ApiError);
		expect(isApiError(err)).toBe(true);
		expect(err.status).toBe(401);
		expect(err.body).toEqual(body);
		expect(err.message).toBe("Sign in first");
	});

	it("throws an ApiError with the generic message for a non-JSON error body", async () => {
		stub(new Response("<html>Bad gateway</html>", { status: 502 }));
		const err = await call(endpoints.deleteLog).catch((e) => e);
		expect(isApiError(err)).toBe(true);
		expect(err.status).toBe(502);
		expect(err.body).toBeUndefined();
		expect(err.message).toBe("Request failed with status 502");
	});

	it("lets a network failure propagate as fetch's TypeError", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn(() => Promise.reject(new TypeError("Failed to fetch")))
		);
		const err = await call(endpoints.deleteLog).catch((e) => e);
		expect(err).toBeInstanceOf(TypeError);
		expect(isApiError(err)).toBe(false);
	});
});
