// Characterization tests for server/routes/program.ts.
// The crash on a program create without name/fields (#38) is in crash.test.js: it needs a real server process.
import { describe, expect, it } from "vitest";

import { Program, api, authGuardTests, authed, registerUser, useDatabase } from "./helpers.js";

useDatabase();

const DATE = "2020-05-01T10:00:00.000Z";
const program = (overrides = {}) => ({ id: "p1", name: "Push", description: "desc", dateModified: DATE, fields: "[]", ...overrides });

describe("POST /api/program/create", () => {
	authGuardTests("post", "/api/program/create");

	it("201 with an empty body and stores the program for the user", async () => {
		const user = await registerUser();
		const res = await authed("post", "/api/program/create", user.token).send(program());
		expect(res.status).toBe(201);
		expect(res.text).toBe("");

		const stored = await Program.findOne({ id: "p1" });
		expect(stored).toMatchObject({ userId: user.id, name: "Push", description: "desc", fields: "[]" });
		expect(stored.dateModified.toISOString()).toBe(DATE);
		expect(stored.isPublic).toBeUndefined();
	});

	it("a second user can create a program with an id another user already used", async () => {
		const a = await registerUser();
		const b = await registerUser();
		const first = await authed("post", "/api/program/create", a.token).send(program());
		const second = await authed("post", "/api/program/create", b.token).send(program());
		expect(first.status).toBe(201);
		expect(second.status).toBe(201);
		expect(await Program.countDocuments({ id: "p1" })).toBe(2);
	});

	// https://github.com/Sebsterio/workout-optimizer/issues/35
	it.fails("#35: a second user creating a program with an id another user already used is rejected", async () => {
		const a = await registerUser();
		const b = await registerUser();
		await authed("post", "/api/program/create", a.token).send(program());
		const second = await authed("post", "/api/program/create", b.token).send(program());
		expect(second.status).toBeGreaterThanOrEqual(400);
		expect(await Program.countDocuments({ id: "p1" })).toBe(1);
	});
});

describe("POST /api/program/update", () => {
	authGuardTests("post", "/api/program/update");

	// The empty 404 became an ErrorBody under the contract (approved on #93).
	it("404 not_found when the program does not exist", async () => {
		const user = await registerUser();
		const res = await authed("post", "/api/program/update", user.token).send({ id: "nope", name: "x", fields: "[]" });
		expect(res.status).toBe(404);
		expect(res.body).toEqual({ error: { code: "not_found", message: "Program not found" } });
	});

	it("401 Unauthorized for another user's program; nothing changes", async () => {
		const owner = await registerUser();
		const other = await registerUser();
		await Program.create({ ...program(), userId: owner.id });
		const res = await authed("post", "/api/program/update", other.token).send({ id: "p1", name: "Hacked", fields: "[]" });
		expect(res.status).toBe(401);
		expect(res.body).toEqual({ error: { code: "unauthorized", message: "Unauthorized" } });
		expect((await Program.findOne({ id: "p1" })).name).toBe("Push");
	});

	it("200 and updates name, description, fields and dateModified", async () => {
		const user = await registerUser();
		await Program.create({ ...program(), userId: user.id });
		const res = await authed("post", "/api/program/update", user.token).send({
			id: "p1",
			name: "Pull",
			description: "new desc",
			fields: "[1]",
			dateModified: "2021-01-01T00:00:00.000Z",
		});
		expect(res.status).toBe(200);
		expect(res.text).toBe("");
		const stored = await Program.findOne({ id: "p1" });
		expect(stored).toMatchObject({ name: "Pull", description: "new desc", fields: "[1]", userId: user.id });
		expect(stored.dateModified.toISOString()).toBe("2021-01-01T00:00:00.000Z");
	});

	// `fields` is required by the contract now, so only the description can be left out (Mongoose 6 drops undefined keys).
	it("leaves the description unchanged when it is not sent", async () => {
		const user = await registerUser();
		await Program.create({ ...program(), userId: user.id });
		const res = await authed("post", "/api/program/update", user.token).send({ id: "p1", name: "Pull", fields: "[1]" });
		expect(res.status).toBe(200);
		const stored = await Program.findOne({ id: "p1" });
		expect(stored).toMatchObject({ name: "Pull", description: "desc", fields: "[1]" });
		expect(stored.dateModified.toISOString()).toBe(DATE);
	});

	it("ignores client fields other than the four it destructures (the mass-assignment claim in #35 does not reproduce)", async () => {
		const owner = await registerUser();
		const other = await registerUser();
		await Program.create({ ...program(), userId: owner.id });
		await authed("post", "/api/program/update", owner.token).send({ id: "p1", name: "Push", fields: "[]", userId: other.id, isPublic: true, author: "X" });
		const stored = await Program.findOne({ id: "p1" });
		expect(stored.userId).toBe(owner.id);
		expect(stored.isPublic).toBeUndefined();
		expect(stored.author).toBeUndefined();
	});
});

describe("POST /api/program/publish", () => {
	authGuardTests("post", "/api/program/publish");

	it("200 with a session, sets the author to the session user's name and id to the _id string", async () => {
		const user = await registerUser({ name: "Ann" });
		const res = await authed("post", "/api/program/publish", user.token).send({ name: "Open", fields: "[]", description: "d", dateModified: DATE });
		expect(res.status).toBe(200);
		expect(res.text).toBe("");

		const stored = await Program.findOne({ name: "Open" });
		expect(stored).toMatchObject({ author: "Ann", isPublic: true, description: "d", fields: "[]" });
		expect(stored.userId).toBeUndefined();
		expect(stored.id).toBe(String(stored._id));
		expect((await Program.findOne({ name: "Open" }).lean()).id).toBe(String(stored._id));
	});

	it("ignores an author the client sends", async () => {
		const user = await registerUser({ name: "Ann" });
		await authed("post", "/api/program/publish", user.token).send({ author: "Anyone", name: "Open", fields: "[]" });
		expect((await Program.findOne({ name: "Open" })).author).toBe("Ann");
	});

	it("400 bad_request naming the missing field when name or fields is missing; nothing is stored", async () => {
		const user = await registerUser();
		const res = await authed("post", "/api/program/publish", user.token).send({ fields: "[]" });
		expect(res.status).toBe(400);
		expect(res.body).toEqual({ error: { code: "bad_request", message: "Invalid fields: name", fields: ["name"] } });
		expect(await Program.countDocuments()).toBe(0);
	});

	// https://github.com/Sebsterio/workout-optimizer/issues/32 (fixed in M4 step 7)
	it("#32: publishing without a session is 401", async () => {
		const res = await api().post("/api/program/publish").send({ name: "Open", fields: "[]" });
		expect(res.status).toBe(401);
	});
});
