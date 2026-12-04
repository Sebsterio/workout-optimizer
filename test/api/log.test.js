// Characterization tests for server/routes/log.ts.
import { describe, expect, it } from "vitest";

import { Log, authGuardTests, authed, registerUser, useDatabase } from "./helpers.js";

useDatabase();

const DATE = "2020-05-01T10:00:00.000Z";

describe("POST /api/log/create", () => {
	authGuardTests("post", "/api/log/create");

	it("201 with an empty body and stores the log for the user", async () => {
		const user = await registerUser();
		const entries = [{ dateStr: "2020-05-01", content: "squats" }];
		const res = await authed("post", "/api/log/create", user.token).send({ dateModified: DATE, entries });
		expect(res.status).toBe(201);
		expect(res.text).toBe("");

		const log = await Log.findOne({ userId: user.id });
		expect(log.dateModified.toISOString()).toBe(DATE);
		expect(log.entries.map((e) => ({ dateStr: e.dateStr, content: e.content }))).toEqual(entries);
	});

	it("a second create for the same user is accepted", async () => {
		const user = await registerUser();
		const first = await authed("post", "/api/log/create", user.token).send({ entries: [] });
		const second = await authed("post", "/api/log/create", user.token).send({ entries: [] });
		expect(first.status).toBe(201);
		expect(second.status).toBe(201);
		expect(await Log.countDocuments({ userId: user.id })).toBe(2);
	});

	// https://github.com/Sebsterio/workout-optimizer/issues/65
	it.fails("#65: a second create for the same user is rejected and leaves one log", async () => {
		const user = await registerUser();
		await authed("post", "/api/log/create", user.token).send({ entries: [] });
		const second = await authed("post", "/api/log/create", user.token).send({ entries: [] });
		expect(second.status).toBeGreaterThanOrEqual(400);
		expect(await Log.countDocuments({ userId: user.id })).toBe(1);
	});

	it("PTs is not in the schema and is dropped", async () => {
		const user = await registerUser();
		await authed("post", "/api/log/create", user.token).send({ entries: [], PTs: ["pt-1"] });
		const raw = await Log.findOne({ userId: user.id }).lean();
		expect(raw.PTs).toBeUndefined();
	});

	// https://github.com/Sebsterio/workout-optimizer/issues/41
	// This assumes the fix stores PTs. PT features are deferred (ADR 0002), so the fix may instead remove the unused
	// PTs read from the route; that changes nothing visible, so then delete this test and keep the pin above.
	it.fails("#41: PTs sent to create is stored", async () => {
		const user = await registerUser();
		await authed("post", "/api/log/create", user.token).send({ entries: [], PTs: ["pt-1"] });
		const raw = await Log.findOne({ userId: user.id }).lean();
		expect(raw.PTs).toEqual(["pt-1"]);
	});
});

describe("POST /api/log/sync", () => {
	authGuardTests("post", "/api/log/sync");

	it("404 Log not found when the user has no log", async () => {
		const user = await registerUser();
		const res = await authed("post", "/api/log/sync", user.token).send({});
		expect(res.status).toBe(404);
		expect(res.body).toEqual({ error: { code: "not_found", message: "Log not found" } });
	});

	it("204 when neither side has a date", async () => {
		const user = await registerUser();
		await Log.create({ userId: user.id });
		const res = await authed("post", "/api/log/sync", user.token).send({});
		expect(res.status).toBe(204);
	});

	it("200 with the log when the remote has a date and the client sends none", async () => {
		const user = await registerUser();
		await Log.create({ userId: user.id, dateModified: DATE, entries: [{ dateStr: "d", content: "c" }] });
		const res = await authed("post", "/api/log/sync", user.token).send({});
		expect(res.status).toBe(200);
		expect(res.body).not.toHaveProperty("userId");
		expect(res.body.dateModified).toBe(DATE);
		expect(res.body.entries).toMatchObject([{ dateStr: "d", content: "c" }]);
	});

	it("200 even when dateModifiedLocal equals the stored date (new Date().getTime ignores its argument)", async () => {
		const user = await registerUser();
		await Log.create({ userId: user.id, dateModified: DATE });
		const res = await authed("post", "/api/log/sync", user.token).send({ dateModifiedLocal: DATE });
		expect(res.status).toBe(200);
	});

	// https://github.com/Sebsterio/workout-optimizer/issues/40
	it.fails("#40: 204 when dateModifiedLocal equals the stored date", async () => {
		const user = await registerUser();
		await Log.create({ userId: user.id, dateModified: DATE });
		const res = await authed("post", "/api/log/sync", user.token).send({ dateModifiedLocal: DATE });
		expect(res.status).toBe(204);
	});

	it("only returns the caller's own log", async () => {
		const a = await registerUser();
		const b = await registerUser();
		await Log.create({ userId: a.id, dateModified: DATE });
		const res = await authed("post", "/api/log/sync", b.token).send({});
		expect(res.status).toBe(404);
	});
});

describe("DELETE /api/log", () => {
	authGuardTests("delete", "/api/log");

	it("200 with an empty body and removes the log", async () => {
		const user = await registerUser();
		await Log.create({ userId: user.id });
		const res = await authed("delete", "/api/log", user.token);
		expect(res.status).toBe(200);
		expect(res.text).toBe("");
		expect(await Log.countDocuments({ userId: user.id })).toBe(0);
	});

	it("400 Log does not exist when there is no log", async () => {
		const user = await registerUser();
		const res = await authed("delete", "/api/log", user.token);
		expect(res.status).toBe(400);
		expect(res.body).toEqual({ error: { code: "bad_request", message: "Log does not exist" } });
	});
});

describe("POST /api/log/entry", () => {
	authGuardTests("post", "/api/log/entry");

	const entryOf = async (user) => {
		const log = await Log.findOne({ userId: user.id });
		return log.entries.map((e) => ({ dateStr: e.dateStr, content: e.content }));
	};

	it("400 Log not found when the user has no log", async () => {
		const user = await registerUser();
		const res = await authed("post", "/api/log/entry", user.token).send({ dateStr: "d1", content: "c" });
		expect(res.status).toBe(400);
		expect(res.body).toEqual({ error: { code: "bad_request", message: "Log not found" } });
	});

	it("adds a new entry and sets dateModified", async () => {
		const user = await registerUser();
		await Log.create({ userId: user.id });
		const res = await authed("post", "/api/log/entry", user.token).send({ dateStr: "d1", content: "c1", dateModified: DATE });
		expect(res.status).toBe(200);
		expect(res.text).toBe("");
		expect(await entryOf(user)).toEqual([{ dateStr: "d1", content: "c1" }]);
		expect((await Log.findOne({ userId: user.id })).dateModified.toISOString()).toBe(DATE);
	});

	it("updates the content of an existing entry", async () => {
		const user = await registerUser();
		await Log.create({ userId: user.id, entries: [{ dateStr: "d1", content: "old" }] });
		const res = await authed("post", "/api/log/entry", user.token).send({ dateStr: "d1", content: "new" });
		expect(res.status).toBe(200);
		expect(await entryOf(user)).toEqual([{ dateStr: "d1", content: "new" }]);
	});

	it("removes an existing entry when content is empty", async () => {
		const user = await registerUser();
		await Log.create({
			userId: user.id,
			entries: [
				{ dateStr: "d1", content: "a" },
				{ dateStr: "d2", content: "b" },
			],
		});
		const res = await authed("post", "/api/log/entry", user.token).send({ dateStr: "d1", content: "" });
		expect(res.status).toBe(200);
		expect(await entryOf(user)).toEqual([{ dateStr: "d2", content: "b" }]);
	});

	it("400 when removing a non-existing entry", async () => {
		const user = await registerUser();
		await Log.create({ userId: user.id });
		const res = await authed("post", "/api/log/entry", user.token).send({ dateStr: "nope", content: "" });
		expect(res.status).toBe(400);
		expect(res.body).toEqual({ error: { code: "bad_request", message: "Unable to remove a non-existing entry" } });
	});
});
