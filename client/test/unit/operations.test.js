import axios from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { updateLogEntry } from "@/state/log/log.operations";
import { modifyProgram, updateRemotePrograms } from "@/state/programs/programs.operations";
import { closeAccount } from "@/state/user/user.operations";

vi.mock("axios", () => ({
	default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
}));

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

let consoleSpy;

beforeEach(() => {
	consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});
	axios.post.mockReset();
	axios.get.mockReset();
	axios.delete.mockReset();
});

afterEach(() => {
	consoleSpy.mockRestore();
	vi.unstubAllGlobals();
});

describe("updateRemoteProgram (through modifyProgram)", () => {
	it("posts to the absolute path '/api/program/update' with the token header", async () => {
		axios.post.mockResolvedValue({ status: 200 });
		const { dispatch } = makeStore(baseState());
		dispatch(modifyProgram({ program, replaceProps: { name: "N" } }));
		await flush();
		expect(axios.post).toHaveBeenCalledTimes(1);
		const [url, , config] = axios.post.mock.calls[0];
		expect(url).toBe("/api/program/update");
		expect(config.headers["x-auth-token"]).toBe("tok");
	});

	// #44 (https://github.com/Sebsterio/workout-optimizer/issues/44) for this request: the editor now lives at
	// /programs/:programId/edit, where a relative path would resolve to /programs/<id>/api/program/update.
	it("uses an absolute path for the update request, whatever page it is sent from", async () => {
		axios.post.mockResolvedValue({ status: 200 });
		const { dispatch } = makeStore(baseState());
		dispatch(modifyProgram({ program, replaceProps: {} }));
		await flush();
		expect(axios.post.mock.calls[0][0].startsWith("/")).toBe(true);
	});

	it("on a 404 rejection it dispatches the update-fail and error actions, and does not POST a create", async () => {
		axios.post.mockRejectedValue({ response: { status: 404, data: {} } });
		const { dispatch, actions } = makeStore(baseState());
		dispatch(updateRemotePrograms());
		await flush();
		expect(axios.post).toHaveBeenCalledTimes(1);
		expect(actions.map((a) => a.type)).toContain("GET_ERROR");
		expect(axios.post.mock.calls.map((c) => c[0])).toEqual(["/api/program/update"]);
	});

	// https://github.com/Sebsterio/workout-optimizer/issues/42
	it.fails("#42: a 404 on update falls back to creating the program", async () => {
		axios.post.mockImplementation((url) =>
			url.endsWith("program/update")
				? Promise.reject({ response: { status: 404, data: {} } })
				: Promise.resolve({ status: 200 })
		);
		const { dispatch } = makeStore(baseState());
		dispatch(updateRemotePrograms());
		await flush();
		expect(axios.post.mock.calls.map((c) => c[0])).toContain("/api/program/create");
	});

	it("skips remote calls when incognito", async () => {
		const state = baseState();
		state.user.isIncognito = true;
		const { dispatch } = makeStore(state);
		dispatch(updateRemotePrograms());
		await flush();
		expect(axios.post).not.toHaveBeenCalled();
	});
});

describe("updateLogEntry", () => {
	const data = { dateStr: "2020 Jan 5", field: { name: "Arms" }, stats: 1 };

	it("posts the entry to the relative path 'api/log/entry'", async () => {
		axios.post.mockResolvedValue({ status: 200 });
		const { dispatch, actions } = makeStore(baseState());
		dispatch(updateLogEntry(data));
		await flush();
		const [url, json] = axios.post.mock.calls[0];
		expect(url).toBe("api/log/entry");
		expect(JSON.parse(json)).toMatchObject({
			dateStr: "2020 Jan 5",
			content: '{"Arms":1}',
		});
		expect(actions.map((a) => a.type)).toEqual([
			"UPDATE_LOCAL_LOG_ENTRIES",
			"UPDATING_REMOTE_LOG",
			"REMOTE_LOG_UPDATED",
		]);
	});

	// https://github.com/Sebsterio/workout-optimizer/issues/44
	it.fails("#44: uses an absolute path for the entry request", async () => {
		axios.post.mockResolvedValue({ status: 200 });
		const { dispatch } = makeStore(baseState());
		dispatch(updateLogEntry(data));
		await flush();
		expect(axios.post.mock.calls[0][0].startsWith("/")).toBe(true);
	});
});

describe("closeAccount", () => {
	const setup = () => {
		axios.post.mockResolvedValue({ status: 200 });
		axios.delete.mockResolvedValue({ status: 200 });
		vi.stubGlobal("localStorage", { clear: vi.fn() });
		const store = makeStore(baseState());
		store.dispatch(closeAccount({ password: "pw" }));
		return store;
	};

	it("posts the form to the relative path 'api/auth/delete'", async () => {
		setup();
		await flush();
		const call = axios.post.mock.calls.find((c) => c[0].endsWith("auth/delete"));
		expect(call[0]).toBe("api/auth/delete");
		expect(JSON.parse(call[1])).toEqual({ password: "pw" });
	});

	// https://github.com/Sebsterio/workout-optimizer/issues/44
	it.fails("#44: uses an absolute path for the account delete request", async () => {
		setup();
		await flush();
		const call = axios.post.mock.calls.find((c) => c[0].endsWith("auth/delete"));
		expect(call[0].startsWith("/")).toBe(true);
	});

	it("logs out (clears localStorage) after the delete succeeds", async () => {
		setup();
		await flush();
		expect(globalThis.localStorage.clear).toHaveBeenCalledTimes(1);
	});
});
