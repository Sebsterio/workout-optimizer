import { describe, expect, it } from "vitest";

import * as actions from "@/state/log/log.actions";
import logReducer, { INITIAL_STATE } from "@/state/log/log.reducer";
import { logActionTypes as $ } from "@/state/log/log.types";

const base = {
	dateModified: "d0",
	isSyncing: false,
	isSynced: false,
	entries: { "2020_Jan_5": { Arms: 1 } },
	programId: "p1",
};

describe("logReducer", () => {
	it("returns the initial state for an unknown action and no state", () => {
		expect(logReducer(undefined, { type: "@@INIT" })).toBe(INITIAL_STATE);
		expect(INITIAL_STATE).toEqual({
			dateModified: null,
			isSyncing: false,
			isSynced: false,
			entries: {},
			programId: null,
		});
	});

	it("returns the same state for an unknown action", () => {
		expect(logReducer(base, { type: "NOPE" })).toBe(base);
	});

	it.each([$.CREATING_REMOTE_LOG, $.UPDATING_REMOTE_LOG, $.SYNCING_LOG])(
		"%s sets isSyncing and clears isSynced",
		(type) => {
			expect(logReducer({ ...base, isSynced: true }, { type })).toEqual({
				...base,
				isSyncing: true,
				isSynced: false,
			});
		}
	);

	it.each([$.REMOTE_LOG_CREATED, $.LOG_UP_TO_DATE, $.REMOTE_LOG_UPDATED])(
		"%s clears isSyncing and sets isSynced",
		(type) => {
			expect(logReducer({ ...base, isSyncing: true }, { type })).toEqual({
				...base,
				isSyncing: false,
				isSynced: true,
			});
		}
	);

	it.each([$.CREATE_REMOTE_LOG_FAIL, $.SYNC_LOG_FAIL, $.UPDATE_REMOTE_LOG_FAIL])(
		"%s clears both flags",
		(type) => {
			expect(logReducer({ ...base, isSyncing: true, isSynced: true }, { type })).toEqual({
				...base,
				isSyncing: false,
				isSynced: false,
			});
		}
	);

	it("LOG_SYNCED returns only the flags and the payload (drops the rest of the state)", () => {
		const payload = { dateModified: "d1", entries: { "2020_Jan_6": { Arms: 2 } } };
		expect(logReducer(base, actions.logSynced(payload))).toEqual({
			isSyncing: false,
			isSynced: true,
			dateModified: "d1",
			entries: { "2020_Jan_6": { Arms: 2 } },
		});
	});

	// https://github.com/Sebsterio/workout-optimizer/issues/43
	it.fails("#43: LOG_SYNCED keeps the rest of the log state", () => {
		const next = logReducer(base, actions.logSynced({ entries: {}, dateModified: "d1" }));
		expect(next.programId).toBe("p1");
	});

	it("UPDATE_LOCAL_LOG_ENTRIES sets dateModified and the updated entries", () => {
		const action = actions.updateLocalLogEntries({
			dateStr: "2020 Jan 5",
			field: { name: "Legs" },
			stats: 3,
			dateModified: "d2",
		});
		expect(logReducer(base, action)).toEqual({
			...base,
			dateModified: "d2",
			entries: { "2020_Jan_5": { Arms: 1, Legs: 3 } },
		});
	});

	it("CLEAR_LOCAL_LOG resets the log but drops programId", () => {
		expect(logReducer(base, actions.clearLocalLog())).toEqual({
			isSyncing: false,
			isSynced: false,
			dateModified: null,
			entries: {},
		});
	});
});
