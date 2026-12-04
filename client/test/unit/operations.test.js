import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { updateLogEntry } from "@/state/log/log.operations";
import { modifyProgram, updateRemotePrograms } from "@/state/programs/programs.operations";
import { closeAccount } from "@/state/user/user.operations";

// Fake store: dispatch runs thunks, records plain actions
const makeStore = (state) => {
	const actions = [];
	const getState = () => state;
	const dispatch = (a) => (typeof a === "function" ? a(dispatch, getState) : actions.push(a));
	return { actions, dispatch, getState };
};

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

const program = { id: "p1", name: "P", fields: [{ name: "Arms" }], isPublic: false };

const baseState = () => ({
	user: { isIncognito: false, token: "tok", id: "u1" },
	log: { entries: { "2020_Jan_5": { Arms: 1 } } },
	programs: { saved: [program], dateModified: null },
});

// fetch stub: `respond(url, init)` returns a Response (or a rejected promise). Calls are read back as {url, method,
// headers, body}.
const stubFetch = (respond) => {
	const fn = vi.fn((url, init) => Promise.resolve(respond(String(url), init)));
	vi.stubGlobal("fetch", fn);
	return fn;
};
const ok = (status = 200) => new Response(null, { status });
const notFound = () =>
	Response.json({ error: { code: "not_found", message: "Not found" } }, { status: 404 });
const requests = (fn) =>
	fn.mock.calls.map(([url, init]) => ({
		url,
		method: init.method,
		headers: init.headers,
		body: init.body === undefined ? undefined : JSON.parse(init.body),
	}));

let consoleSpy;

beforeEach(() => {
	consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});
});

afterEach(() => {
	consoleSpy.mockRestore();
	vi.unstubAllGlobals();
});

describe("updateRemoteProgram (through modifyProgram)", () => {
	it("posts to the absolute path '/api/program/update' with the token header", async () => {
		const fetchMock = stubFetch(() => ok());
		const { dispatch } = makeStore(baseState());
		dispatch(modifyProgram({ program, replaceProps: { name: "N" } }));
		await flush();
		expect(fetchMock).toHaveBeenCalledTimes(1);
		const [req] = requests(fetchMock);
		expect(req.url).toBe("/api/program/update");
		expect(req.method).toBe("POST");
		expect(req.headers["x-auth-token"]).toBe("tok");
	});

	// #44 (https://github.com/Sebsterio/workout-optimizer/issues/44) for this request: the editor now lives at
	// /programs/:programId/edit, where a relative path would resolve to /programs/<id>/api/program/update.
	it("uses an absolute path for the update request, whatever page it is sent from", async () => {
		const fetchMock = stubFetch(() => ok());
		const { dispatch } = makeStore(baseState());
		dispatch(modifyProgram({ program, replaceProps: {} }));
		await flush();
		expect(requests(fetchMock)[0].url.startsWith("/")).toBe(true);
	});

	it("on a 404 rejection it dispatches the update-fail and error actions, and does not POST a create", async () => {
		const fetchMock = stubFetch(() => notFound());
		const { dispatch, actions } = makeStore(baseState());
		dispatch(updateRemotePrograms());
		await flush();
		expect(fetchMock).toHaveBeenCalledTimes(1);
		expect(actions.map((a) => a.type)).toContain("GET_ERROR");
		expect(requests(fetchMock).map((r) => r.url)).toEqual(["/api/program/update"]);
	});

	// https://github.com/Sebsterio/workout-optimizer/issues/42
	it.fails("#42: a 404 on update falls back to creating the program", async () => {
		const fetchMock = stubFetch((url) => (url.endsWith("program/update") ? notFound() : ok()));
		const { dispatch } = makeStore(baseState());
		dispatch(updateRemotePrograms());
		await flush();
		expect(requests(fetchMock).map((r) => r.url)).toContain("/api/program/create");
	});

	it("skips remote calls when incognito", async () => {
		const fetchMock = stubFetch(() => ok());
		const state = baseState();
		state.user.isIncognito = true;
		const { dispatch } = makeStore(state);
		dispatch(updateRemotePrograms());
		await flush();
		expect(fetchMock).not.toHaveBeenCalled();
	});
});

describe("updateLogEntry", () => {
	const data = { dateStr: "2020 Jan 5", field: { name: "Arms" }, stats: 1 };

	it("posts the entry to the absolute path '/api/log/entry'", async () => {
		const fetchMock = stubFetch(() => ok());
		const { dispatch, actions } = makeStore(baseState());
		dispatch(updateLogEntry(data));
		await flush();
		const [req] = requests(fetchMock);
		expect(req.url).toBe("/api/log/entry");
		expect(req.method).toBe("POST");
		expect(req.body).toMatchObject({
			dateStr: "2020 Jan 5",
			content: '{"Arms":1}',
		});
		expect(actions.map((a) => a.type)).toEqual([
			"UPDATE_LOCAL_LOG_ENTRIES",
			"UPDATING_REMOTE_LOG",
			"REMOTE_LOG_UPDATED",
		]);
	});

	// https://github.com/Sebsterio/workout-optimizer/issues/44 (fixed in M4 step 7)
	it("#44: uses an absolute path for the entry request", async () => {
		const fetchMock = stubFetch(() => ok());
		const { dispatch } = makeStore(baseState());
		dispatch(updateLogEntry(data));
		await flush();
		expect(requests(fetchMock)[0].url.startsWith("/")).toBe(true);
	});
});

describe("closeAccount", () => {
	const setup = () => {
		const fetchMock = stubFetch(() => ok());
		vi.stubGlobal("localStorage", { clear: vi.fn() });
		const store = makeStore(baseState());
		store.dispatch(closeAccount({ password: "pw" }));
		return { ...store, fetchMock };
	};

	it("posts the form to the absolute path '/api/auth/delete'", async () => {
		const { fetchMock } = setup();
		await flush();
		const req = requests(fetchMock).find((r) => r.url.endsWith("auth/delete"));
		expect(req.url).toBe("/api/auth/delete");
		expect(req.method).toBe("POST");
		expect(req.body).toEqual({ password: "pw" });
		expect(req.headers["x-auth-token"]).toBe("tok");
	});

	// https://github.com/Sebsterio/workout-optimizer/issues/44 (fixed in M4 step 7)
	it("#44: uses an absolute path for the account delete request", async () => {
		const { fetchMock } = setup();
		await flush();
		const req = requests(fetchMock).find((r) => r.url.endsWith("auth/delete"));
		expect(req.url.startsWith("/")).toBe(true);
	});

	it("logs out (clears localStorage) after the delete succeeds", async () => {
		setup();
		await flush();
		expect(globalThis.localStorage.clear).toHaveBeenCalledTimes(1);
	});
});
