// Characterization tests for server/routes/programs-list.ts.
import { describe, expect, it } from "vitest";

import { ProgramsList, authGuardTests, authed, registerUser, useDatabase } from "./helpers.js";

useDatabase();

const DATE = "2020-05-01T10:00:00.000Z";

describe("POST /api/programs-list", () => {
	authGuardTests("post", "/api/programs-list");

	it("201 with an empty body and stores the list for the user", async () => {
		const user = await registerUser();
		const res = await authed("post", "/api/programs-list", user.token).send({ saved: ["standard", "p1"], dateModified: DATE });
		expect(res.status).toBe(201);
		expect(res.text).toBe("");
		const list = await ProgramsList.findOne({ userId: user.id });
		expect(Array.from(list.saved)).toEqual(["standard", "p1"]);
		expect(list.dateModified.toISOString()).toBe(DATE);
	});

	it("a second create for the same user is accepted", async () => {
		const user = await registerUser();
		await authed("post", "/api/programs-list", user.token).send({ saved: [] });
		const res = await authed("post", "/api/programs-list", user.token).send({ saved: [] });
		expect(res.status).toBe(201);
		expect(await ProgramsList.countDocuments({ userId: user.id })).toBe(2);
	});

	// https://github.com/Sebsterio/workout-optimizer/issues/65
	it.fails("#65: a second create for the same user is rejected and leaves one list", async () => {
		const user = await registerUser();
		await authed("post", "/api/programs-list", user.token).send({ saved: [] });
		const res = await authed("post", "/api/programs-list", user.token).send({ saved: [] });
		expect(res.status).toBeGreaterThanOrEqual(400);
		expect(await ProgramsList.countDocuments({ userId: user.id })).toBe(1);
	});
});

describe("PUT /api/programs-list", () => {
	authGuardTests("put", "/api/programs-list");

	it("400 List not found when the user has no list", async () => {
		const user = await registerUser();
		const res = await authed("put", "/api/programs-list", user.token).send({ saved: [] });
		expect(res.status).toBe(400);
		expect(res.body).toEqual({ error: { code: "bad_request", message: "List not found" } });
	});

	it("200 and replaces saved and dateModified", async () => {
		const user = await registerUser();
		await ProgramsList.create({ userId: user.id, saved: ["a"], dateModified: DATE });
		const res = await authed("put", "/api/programs-list", user.token).send({ saved: ["b", "c"], dateModified: "2021-01-01T00:00:00.000Z" });
		expect(res.status).toBe(200);
		expect(res.text).toBe("");
		const list = await ProgramsList.findOne({ userId: user.id });
		expect(Array.from(list.saved)).toEqual(["b", "c"]);
		expect(list.dateModified.toISOString()).toBe("2021-01-01T00:00:00.000Z");
	});

	it("leaves dateModified unchanged when it is not sent (Mongoose 6 drops undefined keys)", async () => {
		const user = await registerUser();
		await ProgramsList.create({ userId: user.id, saved: ["a"], dateModified: DATE });
		const res = await authed("put", "/api/programs-list", user.token).send({ saved: ["b"] });
		expect(res.status).toBe(200);
		const list = await ProgramsList.findOne({ userId: user.id });
		expect(Array.from(list.saved)).toEqual(["b"]);
		expect(list.dateModified.toISOString()).toBe(DATE);
	});

	it("does not touch another user's list", async () => {
		const a = await registerUser();
		const b = await registerUser();
		await ProgramsList.create({ userId: a.id, saved: ["a"] });
		const res = await authed("put", "/api/programs-list", b.token).send({ saved: ["x"] });
		expect(res.status).toBe(400);
		expect(Array.from((await ProgramsList.findOne({ userId: a.id })).saved)).toEqual(["a"]);
	});
});

describe("POST /api/programs-list/sync", () => {
	authGuardTests("post", "/api/programs-list/sync");

	it("404 Programs list not found when the user has no list", async () => {
		const user = await registerUser();
		const res = await authed("post", "/api/programs-list/sync", user.token).send({});
		expect(res.status).toBe(404);
		expect(res.body).toEqual({ error: { code: "not_found", message: "Programs list not found" } });
	});

	it("204 when neither side has a date", async () => {
		const user = await registerUser();
		await ProgramsList.create({ userId: user.id, saved: ["a"] });
		const res = await authed("post", "/api/programs-list/sync", user.token).send({});
		expect(res.status).toBe(204);
	});

	it("200 with the list when the remote has a date and the client sends none", async () => {
		const user = await registerUser();
		await ProgramsList.create({ userId: user.id, saved: ["a", "b"], dateModified: DATE });
		const res = await authed("post", "/api/programs-list/sync", user.token).send({});
		expect(res.status).toBe(200);
		expect(res.body).toEqual({ saved: ["a", "b"], dateModified: DATE });
		expect(res.body).not.toHaveProperty("userId");
	});

	it("200 even when dateModifiedLocal equals the stored date (new Date().getTime ignores its argument)", async () => {
		const user = await registerUser();
		await ProgramsList.create({ userId: user.id, saved: [], dateModified: DATE });
		const res = await authed("post", "/api/programs-list/sync", user.token).send({ dateModifiedLocal: DATE });
		expect(res.status).toBe(200);
	});

	// https://github.com/Sebsterio/workout-optimizer/issues/40
	it.fails("#40: 204 when dateModifiedLocal equals the stored date", async () => {
		const user = await registerUser();
		await ProgramsList.create({ userId: user.id, saved: [], dateModified: DATE });
		const res = await authed("post", "/api/programs-list/sync", user.token).send({ dateModifiedLocal: DATE });
		expect(res.status).toBe(204);
	});
});

describe("DELETE /api/programs-list", () => {
	authGuardTests("delete", "/api/programs-list");

	it("200 and removes the user's list only", async () => {
		const user = await registerUser();
		const other = await registerUser();
		await ProgramsList.create({ userId: user.id, saved: [] });
		await ProgramsList.create({ userId: other.id, saved: [] });
		const res = await authed("delete", "/api/programs-list", user.token);
		expect(res.status).toBe(200);
		expect(res.text).toBe("");
		expect(await ProgramsList.countDocuments({ userId: user.id })).toBe(0);
		expect(await ProgramsList.countDocuments({ userId: other.id })).toBe(1);
	});

	it("200 even when there is no list", async () => {
		const user = await registerUser();
		expect((await authed("delete", "/api/programs-list", user.token)).status).toBe(200);
	});
});
