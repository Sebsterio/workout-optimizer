// M4 step 10 (#96), review fixes for the sync service.
//
// Contract these tests fix:
//   - startSync takes `userId: () => string | null` (not isSignedIn). A run syncs only when meta.accountId equals
//     userId(); and applyResponse checks it again inside its transaction and writes nothing on a mismatch (cursor,
//     outbox and records stay as they were).
//   - A 400 doesn't stop the sync: the changes it names (`changes.<n>…` in error.fields) are set aside (their outbox
//     entries removed, the records kept, counted in useSyncStatus().rejected), the rest of the batch is sent again, the
//     other batches follow, then the pull. A 400 naming no change sends that batch one change at a time.
//   - A pulled change that wins over the local record also removes the record's pending outbox entry.
//   - clearLocalData() first stops the sync triggers and waits for a running sync.
//   - A request that takes longer than `requestTimeoutMs` is aborted and counts as a network error.
import { db } from "@/data/db.ts";
import { clearLocalData } from "@/data/local-data.ts";
import { countPending, getCursor, setMeta } from "@/data/meta.ts";
import { ensureStarter, getProgram, listSavedPrograms, saveProgram } from "@/data/programs.ts";
import { getSyncStatus, syncNow, useSyncStatus } from "@/sync/sync-service.ts";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { formatHlc } from "@workout-optimizer/shared";
import type { Hlc } from "@workout-optimizer/shared";
import { HttpResponse, delay, http } from "msw";
import { afterEach, describe, expect, it } from "vitest";

import { until } from "../support/async.ts";
import {
	FIELD_X,
	ID_A,
	ID_B,
	logData,
	programData,
	remoteStamp,
	shiftStamp,
} from "../support/builders.ts";
import { fakeSyncServer } from "../support/fake-sync-server.ts";
import { freshDatabasePerTest } from "../support/fresh-db.ts";
import { USER, syncHarness } from "../support/sync-harness.ts";

freshDatabasePerTest();
const { fake, msw } = fakeSyncServer();
const harness = syncHarness();
afterEach(cleanup);

const DATE = "2026-01-01";
const programChange = (id: string, name: string, hlc: Hlc) =>
	({ type: "program", id, hlc, deleted: false, data: programData(name) }) as const;

/** A log entry the schemas refuse (1001-character notes), put straight into the database and the outbox. */
async function insertBadEntry() {
	const hlc = remoteStamp(0, 0);
	const data = logData(DATE, FIELD_X, { notes: "x".repeat(1001) });
	await db.logEntries.put({
		id: `${DATE}:${FIELD_X}`,
		hlc,
		deleted: false,
		data,
		date: DATE,
		fieldId: FIELD_X,
	});
	await db.outbox.put({
		key: `logEntry:${DATE}:${FIELD_X}`,
		type: "logEntry",
		id: `${DATE}:${FIELD_X}`,
		hlc,
	});
	return hlc;
}

describe("one refused record doesn't stop the sync", () => {
	it("a 400 that names no change: the valid program is pushed, the remote change arrives, the bad record is set aside and kept", async () => {
		await saveProgram(ID_A, programData("Valid"));
		await insertBadEntry();
		fake.seed(programChange(ID_B, "Remote", remoteStamp(0, 1)));
		const { result } = renderHook(() => useSyncStatus());
		harness.start();
		await syncNow();

		expect(fake.records.has(`program:${ID_A}`)).toBe(true);
		expect(fake.records.has(`logEntry:${DATE}:${FIELD_X}`)).toBe(false);
		expect((await getProgram(ID_B))?.name).toBe("Remote");
		expect(await db.outbox.count()).toBe(0);
		expect(await db.logEntries.get(`${DATE}:${FIELD_X}`)).toBeDefined(); // kept locally
		expect(getSyncStatus()).toBe("idle");
		await waitFor(() => expect(result.current.rejected).toBe(1));
	});

	it("a 400 that names the change (changes.<n>.data.notes): only that change is set aside, the rest of the batch is resent", async () => {
		await saveProgram(ID_A, programData("Valid"));
		await insertBadEntry();
		msw.use(
			http.post("*/api/sync", async ({ request }) => {
				const body = (await request.clone().json()) as { changes: { data?: { notes?: string } }[] };
				const bad = body.changes.flatMap((c, i) =>
					(c.data?.notes?.length ?? 0) > 1000 ? [i] : []
				);
				if (bad.length > 0)
					return HttpResponse.json(
						{
							error: {
								code: "bad_request",
								message: "Invalid",
								fields: bad.map((i) => `body.changes.${i}.data.notes`),
							},
						},
						{ status: 400 }
					);
				return fake.handle({ request });
			})
		);
		harness.start();
		await syncNow();

		expect(fake.pushes()).toHaveLength(1); // one request with the valid program (the bad one never reached the fake)
		expect(fake.pushes()[0]!.changes.map((c) => c.id)).toEqual([ID_A]);
		expect(await db.outbox.count()).toBe(0);
		expect(getSyncStatus()).toBe("idle");
	});

	it("a later valid edit of the set-aside record queues it again", async () => {
		await insertBadEntry();
		harness.start();
		await syncNow();
		expect(await countPending()).toBe(0);
		const { saveLogEntry } = await import("@/data/log.ts");
		await saveLogEntry(DATE, FIELD_X, logData(DATE, FIELD_X));
		expect(await countPending()).toBe(1);
		await syncNow();
		expect(fake.records.has(`logEntry:${DATE}:${FIELD_X}`)).toBe(true);
	});
});

describe("only the account the device holds is synced", () => {
	it("never runs for a user other than meta.accountId", async () => {
		await saveProgram(ID_A, programData("A"));
		harness.start({ userId: () => "someone-else" });
		await syncNow();
		expect(fake.requests).toEqual([]);
		expect(await countPending()).toBe(1);
	});

	it("never runs when the device holds no account (no meta.accountId)", async () => {
		await db.meta.delete("accountId");
		await saveProgram(ID_A, programData("A"));
		harness.start();
		await syncNow();
		expect(fake.requests).toEqual([]);
	});

	it("a response that arrives after the account changed writes nothing", async () => {
		await saveProgram(ID_A, programData("A"));
		fake.seed(programChange(ID_B, "Remote", remoteStamp(0, 1)));
		fake.beforeRespond = async () => {
			await setMeta("accountId", "another-account"); // as another tab joining another account would
		};
		harness.start();
		await syncNow();
		expect(await getCursor()).toBe(0);
		expect(await getProgram(ID_B)).toBeUndefined();
		expect(await db.outbox.get(`program:${ID_A}`)).toBeDefined();
	});
});

describe("clearing the local data during a sync", () => {
	it("waits for the running sync, and nothing of the old account is left", async () => {
		await saveProgram(ID_A, programData("Old"));
		fake.seed(programChange(ID_B, "Remote", remoteStamp(0, 1)));
		let release!: () => void;
		const blocked = new Promise<void>((resolve) => (release = resolve));
		fake.beforeRespond = () => blocked;
		harness.start();
		await until(() => fake.inflight === 1);

		let cleared = false;
		const clearing = clearLocalData().then(() => (cleared = true));
		await new Promise((resolve) => setTimeout(resolve, 20));
		expect(cleared).toBe(false); // waits for the sync in flight
		release();
		await clearing;

		expect(fake.inflight).toBe(0);
		expect((await listSavedPrograms()).map((p) => p.id)).toEqual(["standard"]);
		expect(await db.logEntries.count()).toBe(0);
	});
});

describe("a stuck outbox entry", () => {
	it("a pulled change that wins over a local edit made during the sync removes the edit's outbox entry", async () => {
		await saveProgram(ID_A, programData("First"));
		let newer: Hlc | undefined;
		msw.use(
			http.post("*/api/sync", async () => {
				// A local edit while the request is out
				await saveProgram(ID_A, programData("During"));
				newer = shiftStamp((await db.programs.get(ID_A))!.hlc, 5000);
				return HttpResponse.json({
					accepted: [],
					ignored: [],
					changes: [{ ...programChange(ID_A, "Remote wins", newer), rev: 1 }],
					cursor: 1,
					more: false,
				});
			})
		);
		harness.start();
		await syncNow();
		expect(await db.programs.get(ID_A)).toMatchObject({
			hlc: newer,
			data: programData("Remote wins"),
		});
		expect(await db.outbox.get(`program:${ID_A}`)).toBeUndefined();
	});
});

describe("request timeout", () => {
	it("aborts a request that takes too long: the status is error and the outbox is kept", async () => {
		await saveProgram(ID_A, programData("A"));
		msw.use(
			http.post("*/api/sync", async () => {
				await delay("infinite");
				return HttpResponse.json({});
			})
		);
		harness.start({ requestTimeoutMs: 50 });
		await syncNow();
		expect(getSyncStatus()).toBe("error");
		expect(await countPending()).toBe(1);
	});
});

// A starter program written on a device whose first sync fails, with the account's edited starter on the server
describe("defaults never overwrite the account's own records", () => {
	const floorOf = async () =>
		formatHlc({ wall: 0, counter: 0, node: (await db.meta.get("node"))!.value as string });

	it("a device with an unchanged starter and a log entry signs in: the account's edited starter and current program survive", async () => {
		await ensureStarter(); // first start, floor-stamped
		const { saveLogEntry } = await import("@/data/log.ts");
		await saveLogEntry(DATE, "standard-arms", logData(DATE, "standard-arms"));
		const edited = { ...programData("Edited starter"), description: "mine" };
		fake.seed({
			type: "program",
			id: "standard",
			hlc: remoteStamp(-1000, 0),
			deleted: false,
			data: edited,
		});
		fake.seed({
			type: "program",
			id: ID_A,
			hlc: remoteStamp(-900, 0),
			deleted: false,
			data: programData("Account current"),
		});
		fake.seed({
			type: "settings",
			id: "settings",
			hlc: remoteStamp(-800, 0),
			deleted: false,
			data: { currentProgramId: ID_A },
		});
		const { enqueueAll } = await import("@/data/local-data.ts");
		await enqueueAll();
		harness.start();
		await syncNow();

		// On the server the account's records stay
		expect((fake.records.get("program:standard") as { data: unknown }).data).toEqual(edited);
		expect((fake.records.get("settings:settings") as { data: unknown }).data).toEqual({
			currentProgramId: ID_A,
		});
		// and locally too
		expect((await getProgram("standard"))?.name).toBe("Edited starter");
		expect((await db.settings.get("settings"))?.data).toEqual({ currentProgramId: ID_A });
	});

	it("the first sync after joining fails, then ensureStarter runs and a later sync succeeds: no overwrite", async () => {
		const edited = programData("Edited starter");
		fake.seed({
			type: "program",
			id: "standard",
			hlc: remoteStamp(-1000, 0),
			deleted: false,
			data: edited,
		});
		fake.seed({
			type: "settings",
			id: "settings",
			hlc: remoteStamp(-900, 0),
			deleted: false,
			data: { currentProgramId: "standard" },
		});
		harness.start();
		msw.use(http.post("*/api/sync", () => HttpResponse.error()));
		await syncNow();
		expect(getSyncStatus()).toBe("error");

		await ensureStarter(); // what joining does after the (failed) first sync
		expect((await db.programs.get("standard"))!.hlc).toBe(await floorOf());
		msw.resetHandlers();
		await syncNow();

		expect((fake.records.get("program:standard") as { data: unknown }).data).toEqual(edited);
		expect((await getProgram("standard"))?.name).toBe("Edited starter");
	});
});
void USER;
