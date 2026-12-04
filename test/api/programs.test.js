// Characterization tests for server/routes/programs.ts.
import { describe, expect, it, vi } from "vitest";

import { Program, ProgramsList, authGuardTests, authed, api, registerUser, useDatabase } from "./helpers.js";

useDatabase();

const DATE = "2020-05-01T10:00:00.000Z";
const make = (userId, id, extra = {}) => Program.create({ userId, id, name: `Program ${id}`, fields: "[]", ...extra });

describe("GET /api/programs/public", () => {
	it("200 with [] when no program is public", async () => {
		const user = await registerUser();
		await make(user.id, "private-1");
		const res = await api().get("/api/programs/public");
		expect(res.status).toBe(200);
		expect(res.body).toEqual([]);
	});

	it("200 with public programs only, without a token", async () => {
		const user = await registerUser();
		await make(user.id, "private-1");
		await make(undefined, "pub-1", { isPublic: true, author: "Guest" });
		const res = await api().get("/api/programs/public");
		expect(res.status).toBe(200);
		expect(res.body).toHaveLength(1);
		expect(res.body[0]).toMatchObject({ id: "pub-1", name: "Program pub-1", isPublic: true, author: "Guest" });
	});

	it("returns at most 10 programs", async () => {
		for (let i = 0; i < 12; i++) await make(undefined, `pub-${i}`, { isPublic: true });
		const res = await api().get("/api/programs/public");
		expect(res.status).toBe(200);
		expect(res.body).toHaveLength(10);
	});

	it("ignores the query string", async () => {
		await make(undefined, "pub-1", { isPublic: true });
		await make(undefined, "pub-2", { isPublic: true });
		const res = await api().get("/api/programs/public?limit=1&author=nobody");
		expect(res.status).toBe(200);
		expect(res.body).toHaveLength(2);
	});
});

describe("POST /api/programs/sync", () => {
	authGuardTests("post", "/api/programs/sync");

	const sync = (user, body = {}) => authed("post", "/api/programs/sync", user.token).send(body);

	it("404 Programs list not found when the user has no list", async () => {
		const user = await registerUser();
		const res = await sync(user);
		expect(res.status).toBe(404);
		expect(res.body).toEqual({ error: { code: "not_found", message: "Programs list not found" } });
	});

	it("204 when neither side has a date", async () => {
		const user = await registerUser();
		await ProgramsList.create({ userId: user.id, saved: ["p1"] });
		expect((await sync(user)).status).toBe(204);
	});

	it("204 when dateModified equals the stored date", async () => {
		const user = await registerUser();
		await ProgramsList.create({ userId: user.id, saved: ["p1"], dateModified: DATE });
		expect((await sync(user, { dateModified: DATE })).status).toBe(204);
	});

	it("200 with programs in saved order, 'standard' as a string and unknown ids as null", async () => {
		const user = await registerUser();
		await make(user.id, "a");
		await make(user.id, "b");
		await ProgramsList.create({ userId: user.id, saved: ["b", "standard", "missing", "a"], dateModified: DATE });
		const res = await sync(user);
		expect(res.status).toBe(200);
		expect(res.body).toHaveLength(4);
		expect(res.body[0]).toMatchObject({ id: "b", name: "Program b" });
		expect(res.body[1]).toBe("standard");
		expect(res.body[2]).toBeNull();
		expect(res.body[3]).toMatchObject({ id: "a", name: "Program a" });
	});

	// ADR 0023: every query is scoped to the session user. Found by the step 7 review.
	it("another user's private program in the saved list syncs as null; a public one is returned", async () => {
		const owner = await registerUser();
		const user = await registerUser();
		await make(owner.id, "private1");
		await make(undefined, "pub1", { isPublic: true, author: "Guest" });
		await ProgramsList.create({ userId: user.id, saved: ["private1", "pub1"], dateModified: DATE });
		const res = await sync(user);
		expect(res.status).toBe(200);
		expect(res.body[0]).toBeNull();
		expect(res.body[1]).toMatchObject({ id: "pub1", isPublic: true });
	});

	it("200 with an empty array for an empty saved list when the dates differ", async () => {
		const user = await registerUser();
		await ProgramsList.create({ userId: user.id, saved: [], dateModified: DATE });
		const res = await sync(user);
		expect(res.status).toBe(200);
		expect(res.body).toEqual([]);
	});

	it("a saved id that is not a valid regex makes the sync 400, without the database message", async () => {
		const user = await registerUser();
		await ProgramsList.create({ userId: user.id, saved: ["("], dateModified: DATE });
		const res = await sync(user);
		expect(res.status).toBe(400);
		expect(res.body).toEqual({ error: { code: "bad_request", message: "Invalid request data" } });
	});

	// https://github.com/Sebsterio/workout-optimizer/issues/34
	it.fails("#34: a saved id that is not a valid regex still syncs with 200", async () => {
		const user = await registerUser();
		await ProgramsList.create({ userId: user.id, saved: ["("], dateModified: DATE });
		const res = await sync(user);
		expect(res.status).toBe(200);
	});
});

describe("DELETE /api/programs/:id", () => {
	authGuardTests("delete", "/api/programs/p1");

	it("200 with an empty body and removes the user's program", async () => {
		const user = await registerUser();
		await make(user.id, "p1");
		const res = await authed("delete", "/api/programs/p1", user.token);
		expect(res.status).toBe(200);
		expect(res.text).toBe("");
		expect(await Program.countDocuments({ id: "p1" })).toBe(0);
	});

	it("400 Program does not exist when the id is unknown", async () => {
		const user = await registerUser();
		const res = await authed("delete", "/api/programs/nope", user.token);
		expect(res.status).toBe(400);
		expect(res.body).toEqual({ error: { code: "bad_request", message: "Program does not exist" } });
	});

	it("400 Unauthorized for another user's program; it stays", async () => {
		const owner = await registerUser();
		const other = await registerUser();
		await make(owner.id, "p1");
		const res = await authed("delete", "/api/programs/p1", other.token);
		expect(res.status).toBe(400);
		expect(res.body).toEqual({ error: { code: "bad_request", message: "Unauthorized" } });
		expect(await Program.countDocuments({ id: "p1" })).toBe(1);
	});
});

describe("DELETE /api/programs/:id ownership", () => {
	it("deletes with the id and the authorised user together", async () => {
		const user = await registerUser();
		await make(user.id, "p1");
		const spy = vi.spyOn(Program, "findOneAndDelete");
		const res = await authed("delete", "/api/programs/p1", user.token);
		expect(res.status).toBe(200);
		expect(spy).toHaveBeenCalledWith({ id: "p1", userId: user.id });
		spy.mockRestore();
	});
});

describe("DELETE /api/programs", () => {
	authGuardTests("delete", "/api/programs");

	it("200 and removes all of the user's programs, leaving other users' and public ones", async () => {
		const user = await registerUser();
		const other = await registerUser();
		await make(user.id, "a");
		await make(user.id, "b");
		await make(other.id, "c");
		await make(undefined, "pub", { isPublic: true });
		const res = await authed("delete", "/api/programs", user.token);
		expect(res.status).toBe(200);
		expect(res.text).toBe("");
		expect((await Program.find().sort({ id: 1 })).map((p) => p.id)).toEqual(["c", "pub"]);
	});

	it("200 when the user has no programs", async () => {
		const user = await registerUser();
		expect((await authed("delete", "/api/programs", user.token)).status).toBe(200);
	});
});
