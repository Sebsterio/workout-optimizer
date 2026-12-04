// The public program library (M4 step 9, #95): GET /api/library and POST /api/library, on the `publicPrograms`
// collection. The old /api/programs/public and /api/program/publish stay until step 11 (programs.test.js, program.test.js).
import { randomUUID } from "node:crypto";
import * as shared from "@workout-optimizer/shared";
import { describe, expect, it } from "vitest";

import { api, authGuardTests, authed, mongoose, registerUser, useDatabase } from "./helpers.js";
import { LIBRARY, fieldData, programData } from "./sync-helpers.js";

useDatabase();

const published = () => mongoose.connection.db.collection("publicPrograms");
const publish = (user, body) => authed("post", LIBRARY, user.token).send(body);

describe("GET /api/library", () => {
	it("200 [] when nothing is published, without a session", async () => {
		const res = await api().get(LIBRARY);
		expect(res.status).toBe(200);
		expect(res.body).toEqual([]);
	});

	it("ignores the session: a forged cookie or a valid one gets the same answer", async () => {
		const user = await registerUser();
		await publish(user, programData());
		const anonymous = await api().get(LIBRARY);
		const forged = await api().get(LIBRARY).set("Cookie", "better-auth.session_token=forged.value");
		const signedIn = await authed("get", LIBRARY, user.token);
		expect(forged.status).toBe(200);
		expect(signedIn.status).toBe(200);
		expect(forged.body).toEqual(anonymous.body);
		expect(signedIn.body).toEqual(anonymous.body);
		expect(anonymous.body).toHaveLength(1);
	});

	it("the 20 newest, newest first, with no authorId or _id in the answer", async () => {
		const authorId = new mongoose.Types.ObjectId();
		const base = Date.now();
		// 25 published programs with distinct, known dates (inserted directly so the order doesn't depend on timing).
		const docs = Array.from({ length: 25 }, (_, i) => ({
			id: randomUUID(),
			authorId,
			author: "Ann",
			name: `Program ${i}`,
			description: `Description ${i}`,
			fields: [fieldData(randomUUID())],
			publishedAt: new Date(base + i * 1000),
		}));
		await published().insertMany([...docs].reverse());

		const res = await api().get(LIBRARY);
		expect(res.status).toBe(200);
		expect(res.body).toHaveLength(20);
		expect(res.body.map((p) => p.name)).toEqual(Array.from({ length: 20 }, (_, i) => `Program ${24 - i}`));
		for (const program of res.body) {
			expect(Object.keys(program).sort()).toEqual(["author", "description", "fields", "id", "name", "publishedAt"]);
		}
		expect(res.body[0].publishedAt).toBe(new Date(base + 24_000).toISOString());
		expect(res.body[0].id).toBe(docs[24].id);
		expect(res.body[0].fields).toEqual(docs[24].fields);
		expect(JSON.stringify(res.body)).not.toContain(authorId.toString());
	});

	it("matches the contract's PublicProgram list", async () => {
		const user = await registerUser();
		await publish(user, programData());
		const res = await api().get(LIBRARY);
		expect(shared.endpoints.listLibrary.response.body.safeParse(res.body).success).toBe(true);
	});

	it("does not list the old public programs, and the old endpoint does not list these", async () => {
		const user = await registerUser();
		await authed("post", "/api/program/publish", user.token).send({ name: "Old", fields: "[]" });
		await publish(user, programData({ name: "New" }));
		expect((await api().get(LIBRARY)).body.map((p) => p.name)).toEqual(["New"]);
		expect((await api().get("/api/programs/public")).body.map((p) => p.name)).toEqual(["Old"]);
	});
});

describe("POST /api/library", () => {
	authGuardTests("post", LIBRARY);

	it("403 without an Origin or from another origin, before the session is looked at", async () => {
		const user = await registerUser();
		const none = await authed("post", LIBRARY, user.token).unset("Origin").send(programData());
		const evil = await authed("post", LIBRARY, user.token).set("Origin", "https://evil.example").send(programData());
		const anonymous = await api().post(LIBRARY).set("Origin", "https://evil.example").send(programData());
		for (const res of [none, evil, anonymous]) {
			expect(res.status).toBe(403);
			expect(res.body).toEqual({ error: { code: "forbidden", message: "Cross-origin request refused" } });
		}
		expect(await published().countDocuments()).toBe(0);
	});

	it("201 { id }: a new UUID that is none of the ids in the program sent; field ids are kept", async () => {
		const user = await registerUser();
		const fieldId = randomUUID();
		const body = programData({ name: "Push", description: "Upper body", fields: [fieldData(fieldId), fieldData("standard-arms")] });
		const before = Date.now();
		const res = await publish(user, body);
		const after = Date.now();
		expect(res.status).toBe(201);
		expect(Object.keys(res.body)).toEqual(["id"]);
		expect(shared.Uuid.safeParse(res.body.id).success).toBe(true);
		expect(body.fields.map((f) => f.id)).not.toContain(res.body.id);

		const list = (await api().get(LIBRARY)).body;
		expect(list).toHaveLength(1);
		expect(list[0]).toMatchObject({ id: res.body.id, name: "Push", description: "Upper body", author: user.name });
		// The published copy keeps the field ids and everything in them.
		expect(list[0].fields).toEqual(body.fields);
		expect(list[0].fields[0].id).toBe(fieldId);
		const publishedAt = new Date(list[0].publishedAt).getTime();
		expect(publishedAt).toBeGreaterThanOrEqual(before);
		expect(publishedAt).toBeLessThanOrEqual(after);
	});

	it("stores the session user as author (name, and the id as an ObjectId), whatever the body says", async () => {
		const user = await registerUser({ name: "Ann Author" });
		const res = await publish(user, { ...programData(), author: "Mallory", authorId: "x" });
		// Unknown keys are rejected rather than ignored (the body is strict), so nothing sent can pick the author.
		expect(res.status).toBe(400);

		const ok = await publish(user, programData());
		expect(ok.status).toBe(201);
		const stored = await published().findOne({ id: ok.body.id });
		expect(stored.author).toBe("Ann Author");
		expect(stored.authorId).toBeInstanceOf(mongoose.Types.ObjectId);
		expect(stored.authorId.toString()).toBe(user.id);
		expect(stored.publishedAt).toBeInstanceOf(Date);
		expect((await api().get(LIBRARY)).body[0].author).toBe("Ann Author");
	});

	it("each publish makes a new copy with a new id, even for the same program", async () => {
		const user = await registerUser();
		const body = programData();
		const first = await publish(user, body);
		const second = await publish(user, body);
		expect(first.status).toBe(201);
		expect(second.status).toBe(201);
		expect(second.body.id).not.toBe(first.body.id);
		expect(await published().countDocuments()).toBe(2);
	});

	it.each([
		["an unknown top-level key", (b) => (b.id = randomUUID())],
		["an unknown key in a field", (b) => (b.fields[0].extra = 1)],
		["no name", (b) => delete b.name],
		["no fields", (b) => delete b.fields],
		["an empty name", (b) => (b.name = " ")],
		["a name over 100 characters", (b) => (b.name = "x".repeat(101))],
		["a field with no icon", (b) => delete b.fields[0].icon],
		["more than 30 fields", (b) => (b.fields = Array.from({ length: 31 }, () => fieldData()))],
		["fields as a JSON string (the old format)", (b) => (b.fields = "[]")],
	])("400 bad_request with fields for %s, and nothing is published", async (_name, mutate) => {
		const user = await registerUser();
		const body = programData();
		mutate(body);
		const res = await publish(user, body);
		expect(res.status).toBe(400);
		expect(res.body.error.code).toBe("bad_request");
		expect(res.body.error.fields.length).toBeGreaterThan(0);
		expect(await published().countDocuments()).toBe(0);
	});

	it("the response matches the contract", async () => {
		const user = await registerUser();
		const res = await publish(user, programData());
		expect(res.status).toBe(shared.endpoints.publishToLibrary.response.status);
		expect(shared.endpoints.publishToLibrary.response.body.safeParse(res.body).success).toBe(true);
	});
});

// Review of #127.
describe("POST /api/library: what a synced program may hold, it may publish", () => {
	it("publishes a program with an empty description", async () => {
		const user = await registerUser();
		const res = await authed("post", LIBRARY, user.token).send(programData({ description: "" }));
		expect(res.status).toBe(201);
		const [published] = (await api().get(LIBRARY)).body;
		expect(published).toMatchObject({ id: res.body.id, description: "" });
	});

	it("takes a body over the global 100 kB limit, as /api/sync does", async () => {
		const user = await registerUser();
		// 3 bytes a character in UTF-8: about 180 kB, within the schema's caps.
		const body = programData({
			description: "あ".repeat(2000),
			fields: Array.from({ length: 30 }, () => fieldData(randomUUID(), { name: "あ".repeat(50), description: "あ".repeat(1000) })),
		});
		const size = Buffer.byteLength(JSON.stringify(body));
		expect(size).toBeGreaterThan(100_000);
		expect(size).toBeLessThan(shared.SYNC_LIMITS.serverBodyLimitBytes);
		expect((await authed("post", LIBRARY, user.token).send(body)).status).toBe(201);
	});
});
