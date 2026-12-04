import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { updateLogEntry } from "@/state/log/log.operations";
import { modifyProgram, updateRemotePrograms } from "@/state/programs/programs.operations";
import { closeAccount, logout } from "@/state/user/user.operations";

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
	user: { isIncognito: false, id: "u1" },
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
	it("posts to the absolute path '/api/program/update' and sends no x-auth-token (the session is a cookie)", async () => {
		const fetchMock = stubFetch(() => ok());
		const { dispatch } = makeStore(baseState());
		dispatch(modifyProgram({ program, replaceProps: { name: "N" } }));
		await flush();
		expect(fetchMock).toHaveBeenCalledTimes(1);
		const [req] = requests(fetchMock);
		expect(req.url).toBe("/api/program/update");
		expect(req.method).toBe("POST");
		expect(req.headers["x-auth-token"]).toBeUndefined();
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
	// Better Auth's answer to a wrong password: 400 { code, message }
	const wrongPassword = () =>
		Response.json({ code: "INVALID_PASSWORD", message: "Invalid password" }, { status: 400 });

	const setup = (respond = () => ok()) => {
		const fetchMock = stubFetch(respond);
		vi.stubGlobal("localStorage", { clear: vi.fn() });
		const store = makeStore(baseState());
		store.dispatch(closeAccount({ password: "pw" }));
		return { ...store, fetchMock };
	};

	// Better Auth's client sends an absolute URL on the app's own origin
	const pathOf = (r) => new URL(r.url, "http://localhost").pathname;

	it("posts only the password to '/api/auth/delete-user', and nothing else", async () => {
		const { fetchMock } = setup();
		await flush();
		const reqs = requests(fetchMock);
		expect(reqs.map(pathOf).filter((p) => p !== "/api/auth/sign-out")).toEqual([
			"/api/auth/delete-user",
		]);
		const req = reqs.find((r) => pathOf(r) === "/api/auth/delete-user");
		expect(req.method).toBe("POST");
		expect(req.body).toEqual({ password: "pw" });
		expect(req.headers["x-auth-token"]).toBeUndefined();
	});

	// https://github.com/Sebsterio/workout-optimizer/issues/44 (fixed in M4 step 7)
	it("#44: sends the account delete request to an absolute path", async () => {
		const { fetchMock } = setup();
		await flush();
		const req = requests(fetchMock).find((r) => pathOf(r) === "/api/auth/delete-user");
		expect(/^(https?:\/\/[^/]+)?\/api\//.test(String(req.url))).toBe(true);
	});

	it("logs out (clears localStorage) after the delete succeeds", async () => {
		setup();
		await flush();
		expect(globalThis.localStorage.clear).toHaveBeenCalledTimes(1);
	});

	it("after the delete succeeds, clears the local data without a sign-out request (the session is gone with the account)", async () => {
		const { fetchMock, actions } = setup();
		await flush();
		expect(requests(fetchMock).map(pathOf)).toEqual(["/api/auth/delete-user"]);
		expect(actions.map((a) => a.type)).toContain("CLEAR_USER_DATA");
		expect(globalThis.localStorage.clear).toHaveBeenCalledTimes(1);
	});

	it("with a wrong password: raises the error alert and deletes nothing, locally or remotely", async () => {
		const { fetchMock, actions } = setup(() => wrongPassword());
		await flush();
		// one request only: no log, programs-list or programs deletion
		expect(requests(fetchMock).map(pathOf)).toEqual(["/api/auth/delete-user"]);
		expect(globalThis.localStorage.clear).not.toHaveBeenCalled();
		expect(actions.map((a) => a.type)).toEqual(["CLEAR_ERROR", "GET_ERROR"]);
		const alert = actions.find((a) => a.type === "GET_ERROR").payload;
		expect(alert.status).toBe(400);
		expect(alert.message).toBe("Invalid password");
	});
});

describe("logout", () => {
	const SIGN_OUT_FAILED = "Couldn't sign out. Check your connection and try again.";
	const pathOf = (r) => new URL(r.url, "http://localhost").pathname;

	const setup = (respond, state = baseState()) => {
		const fetchMock = stubFetch(respond);
		vi.stubGlobal("localStorage", { clear: vi.fn() });
		const store = makeStore(state);
		store.dispatch(logout());
		return { ...store, fetchMock };
	};
	const types = (actions) => actions.map((a) => a.type);
	const expectCleared = (actions) => {
		expect(types(actions)).toContain("CLEAR_USER_DATA");
		expect(globalThis.localStorage.clear).toHaveBeenCalledTimes(1);
		expect(types(actions)).not.toContain("GET_ERROR");
	};
	const expectSignedInStill = (actions) => {
		expect(types(actions)).not.toContain("CLEAR_USER_DATA");
		expect(globalThis.localStorage.clear).not.toHaveBeenCalled();
		const errors = actions.filter((a) => a.type === "GET_ERROR");
		expect(errors).toHaveLength(1);
		expect(errors[0].payload.message).toBe(SIGN_OUT_FAILED);
	};

	it("sign-out succeeds: posts to '/api/auth/sign-out', then clears the local data", async () => {
		const { fetchMock, actions } = setup(() => Response.json({ success: true }));
		await flush();
		expect(requests(fetchMock).map(pathOf)).toEqual(["/api/auth/sign-out"]);
		expectCleared(actions);
	});

	it("sign-out fails with a network error: the user is not cleared and sees the error", async () => {
		const { actions } = setup(() => Promise.reject(new TypeError("Failed to fetch")));
		await flush();
		expectSignedInStill(actions);
	});

	it("sign-out answers 500: the same as offline, the user is not cleared", async () => {
		const { actions } = setup(() =>
			Response.json(
				{ error: { code: "internal", message: "Something went wrong" } },
				{ status: 500 }
			)
		);
		await flush();
		expectSignedInStill(actions);
	});

	it("sign-out answers 401 (no session to end): the local data is cleared", async () => {
		const { actions } = setup(() =>
			Response.json({ error: { code: "unauthorized", message: "Not signed in" } }, { status: 401 })
		);
		await flush();
		expectCleared(actions);
	});

	it("incognito: no request, the local data is cleared", async () => {
		const state = baseState();
		state.user.isIncognito = true;
		const { fetchMock, actions } = setup(() => ok(), state);
		await flush();
		expect(fetchMock).not.toHaveBeenCalled();
		expectCleared(actions);
	});
});
