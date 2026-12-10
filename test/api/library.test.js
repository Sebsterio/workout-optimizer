// The public protocol library (M4 step 9, #95): GET /api/library and POST /api/library, on the `publicProtocols`
// collection. The old /api/protocols/public and /api/protocol/publish were retired in step 11 (#97).
import { randomUUID } from "node:crypto";
import * as shared from "@workout-optimizer/shared";
import { describe, expect, it } from "vitest";

import { api, authGuardTests, authed, mongoose, registerUser, useDatabase } from "./helpers.js";
import { LIBRARY, targetData, protocolData } from "./sync-helpers.js";

useDatabase();

const published = () => mongoose.connection.db.collection("publicProtocols");
const publish = (user, body) => authed("post", LIBRARY, user.token).send(body);

describe("GET /api/library", () => {
	it("200 [] when nothing is published, without a session", async () => {
		const res = await api().get(LIBRARY);
		expect(res.status).toBe(200);
		expect(res.body).toEqual([]);
	});

	it("ignores the session: a forged cookie or a valid one gets the same answer", async () => {
		const user = await registerUser();
		await publish(user, protocolData());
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
		// 25 published protocols with distinct, known dates (inserted directly so the order doesn't depend on timing).
		const docs = Array.from({ length: 25 }, (_, i) => ({
			id: randomUUID(),
			authorId,
			author: "Ann",
			name: `Protocol ${i}`,
			description: `Description ${i}`,
			targets: [targetData(randomUUID())],
			publishedAt: new Date(base + i * 1000),
		}));
		await published().insertMany([...docs].reverse());

		const res = await api().get(LIBRARY);
		expect(res.status).toBe(200);
		expect(res.body).toHaveLength(20);
		expect(res.body.map((p) => p.name)).toEqual(Array.from({ length: 20 }, (_, i) => `Protocol ${24 - i}`));
		for (const protocol of res.body) {
			expect(Object.keys(protocol).sort()).toEqual(["author", "description", "id", "name", "publishedAt", "targets"]);
		}
		expect(res.body[0].publishedAt).toBe(new Date(base + 24_000).toISOString());
		expect(res.body[0].id).toBe(docs[24].id);
		expect(res.body[0].targets).toEqual(docs[24].targets);
		expect(JSON.stringify(res.body)).not.toContain(authorId.toString());
	});

	it("matches the contract's PublicProtocol list", async () => {
		const user = await registerUser();
		await publish(user, protocolData());
		const res = await api().get(LIBRARY);
		expect(shared.endpoints.listLibrary.response.body.safeParse(res.body).success).toBe(true);
	});

	it("the old /api/protocols/public endpoint is gone: a JSON 404", async () => {
		const res = await api().get("/api/protocols/public");
		expect(res.status).toBe(404);
		expect(res.body).toEqual({ error: { code: "not_found", message: "Not found" } });
	});
});

describe("POST /api/library", () => {
	authGuardTests("post", LIBRARY);

	it("403 without an Origin or from another origin, before the session is looked at", async () => {
		const user = await registerUser();
		const none = await authed("post", LIBRARY, user.token).unset("Origin").send(protocolData());
		const evil = await authed("post", LIBRARY, user.token).set("Origin", "https://evil.example").send(protocolData());
		const anonymous = await api().post(LIBRARY).set("Origin", "https://evil.example").send(protocolData());
		for (const res of [none, evil, anonymous]) {
			expect(res.status).toBe(403);
			expect(res.body).toEqual({ error: { code: "forbidden", message: "Cross-origin request refused" } });
		}
		expect(await published().countDocuments()).toBe(0);
	});

	it("201 { id }: a new UUID that is none of the ids in the protocol sent; target ids are kept", async () => {
		const user = await registerUser();
		const targetId = randomUUID();
		const body = protocolData({ name: "Push", description: "Upper body", targets: [targetData(targetId), targetData("standard-arms")] });
		const before = Date.now();
		const res = await publish(user, body);
		const after = Date.now();
		expect(res.status).toBe(201);
		expect(Object.keys(res.body)).toEqual(["id"]);
		expect(shared.Uuid.safeParse(res.body.id).success).toBe(true);
		expect(body.targets.map((f) => f.id)).not.toContain(res.body.id);

		const list = (await api().get(LIBRARY)).body;
		expect(list).toHaveLength(1);
		expect(list[0]).toMatchObject({ id: res.body.id, name: "Push", description: "Upper body", author: user.name });
		// The published copy keeps the target ids and everything in them.
		expect(list[0].targets).toEqual(body.targets);
		expect(list[0].targets[0].id).toBe(targetId);
		const publishedAt = new Date(list[0].publishedAt).getTime();
		expect(publishedAt).toBeGreaterThanOrEqual(before);
		expect(publishedAt).toBeLessThanOrEqual(after);
	});

	it("stores the session user as author (name, and the id as an ObjectId), whatever the body says", async () => {
		const user = await registerUser({ name: "Ann Author" });
		const res = await publish(user, { ...protocolData(), author: "Mallory", authorId: "x" });
		// Unknown keys are rejected rather than ignored (the body is strict), so nothing sent can pick the author.
		expect(res.status).toBe(400);

		const ok = await publish(user, protocolData());
		expect(ok.status).toBe(201);
		const stored = await published().findOne({ id: ok.body.id });
		expect(stored.author).toBe("Ann Author");
		expect(stored.authorId).toBeInstanceOf(mongoose.Types.ObjectId);
		expect(stored.authorId.toString()).toBe(user.id);
		expect(stored.publishedAt).toBeInstanceOf(Date);
		expect((await api().get(LIBRARY)).body[0].author).toBe("Ann Author");
	});

	it("each publish makes a new copy with a new id, even for the same protocol", async () => {
		const user = await registerUser();
		const body = protocolData();
		const first = await publish(user, body);
		const second = await publish(user, body);
		expect(first.status).toBe(201);
		expect(second.status).toBe(201);
		expect(second.body.id).not.toBe(first.body.id);
		expect(await published().countDocuments()).toBe(2);
	});

	it.each([
		["an unknown top-level key", (b) => (b.id = randomUUID())],
		["an unknown key in a target", (b) => (b.targets[0].extra = 1)],
		["no name", (b) => delete b.name],
		["no targets", (b) => delete b.targets],
		["an empty name", (b) => (b.name = " ")],
		["a name over 100 characters", (b) => (b.name = "x".repeat(101))],
		["a target with no icon", (b) => delete b.targets[0].icon],
		["more than 30 targets", (b) => (b.targets = Array.from({ length: 31 }, () => targetData()))],
		["targets as a JSON string (the old format)", (b) => (b.targets = "[]")],
	])("400 bad_request with fields for %s, and nothing is published", async (_name, mutate) => {
		const user = await registerUser();
		const body = protocolData();
		mutate(body);
		const res = await publish(user, body);
		expect(res.status).toBe(400);
		expect(res.body.error.code).toBe("bad_request");
		expect(res.body.error.fields.length).toBeGreaterThan(0);
		expect(await published().countDocuments()).toBe(0);
	});

	it("the response matches the contract", async () => {
		const user = await registerUser();
		const res = await publish(user, protocolData());
		expect(res.status).toBe(shared.endpoints.publishToLibrary.response.status);
		expect(shared.endpoints.publishToLibrary.response.body.safeParse(res.body).success).toBe(true);
	});
});

// Review of #127.
describe("POST /api/library: what a synced protocol may hold, it may publish", () => {
	it("publishes a protocol with an empty description", async () => {
		const user = await registerUser();
		const res = await authed("post", LIBRARY, user.token).send(protocolData({ description: "" }));
		expect(res.status).toBe(201);
		const [published] = (await api().get(LIBRARY)).body;
		expect(published).toMatchObject({ id: res.body.id, description: "" });
	});

	it("takes a body over the global 100 kB limit, as /api/sync does", async () => {
		const user = await registerUser();
		// 3 bytes a character in UTF-8: about 180 kB, within the schema's caps.
		const body = protocolData({
			description: "あ".repeat(2000),
			targets: Array.from({ length: 30 }, () => targetData(randomUUID(), { name: "あ".repeat(50), description: "あ".repeat(1000) })),
		});
		const size = Buffer.byteLength(JSON.stringify(body));
		expect(size).toBeGreaterThan(100_000);
		expect(size).toBeLessThan(shared.SYNC_LIMITS.serverBodyLimitBytes);
		expect((await authed("post", LIBRARY, user.token).send(body)).status).toBe(201);
	});
});
