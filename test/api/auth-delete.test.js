// Account deletion (M4 step 8, ADR 0024, #39): POST /api/auth/delete-user asks for the password, clears our own
// collections in one transaction (beforeDelete), then Better Auth deletes the user, its sessions and its accounts.
import { randomUUID } from "node:crypto";
import { Writable } from "node:stream";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";

import { createApp } from "../../server/app.ts";
import { deleteUserData } from "../../server/auth.ts";
import { createLogger } from "../../server/logger.ts";
import PublicProgram from "../../server/models/public-program.ts";
import { Log, ORIGIN, Program, ProgramsList, api, authed, cookieHeader, mongoose, registerUser, uniqueIp, useDatabase } from "./helpers.js";
import { LIBRARY, createDevice, day, logChange, programChange, programData, settingsChange } from "./sync-helpers.js";

useDatabase();

const DELETE = "/api/auth/delete-user";
const collection = (name) => mongoose.connection.db.collection(name);
const oid = (id) => new mongoose.Types.ObjectId(id);

/** A logger writing JSON lines into memory. */
function capturedLogger(level = "info") {
	const chunks = [];
	const stream = new Writable({
		write(chunk, _enc, cb) {
			chunks.push(chunk.toString());
			cb();
		},
	});
	return { logger: createLogger({ level, stream }), lines: () => chunks.join("").split("\n").filter(Boolean).map((l) => JSON.parse(l)) };
}

/** A log, a program and a programs list for the user, and a second sign-in (so there are two sessions). */
async function seed(user) {
	await Log.create({ userId: user.id, entries: [] });
	await Program.create({ userId: user.id, id: "p1", name: "P", fields: "[]" });
	await ProgramsList.create({ userId: user.id, saved: ["p1"] });
	const second = await api().post("/api/auth/sign-in/email").set("X-Forwarded-For", uniqueIp()).send({ email: user.email, password: user.password });
	return cookieHeader(second);
}

/**
 * One sync record of each type, pushed through POST /api/sync, and a published copy of a program through
 * POST /api/library (M4 step 9). Returns the program's id.
 */
async function seedSync(user) {
	const device = createDevice(user);
	const programId = randomUUID();
	await device.push([logChange(day(0), "standard-arms", device.stamp()), programChange(programId, device.stamp()), settingsChange(device.stamp(), programId)]);
	const published = await authed("post", LIBRARY, user.token).send(programData({ name: `Shared by ${user.name}` }));
	expect(published.status).toBe(201);
	return programId;
}

/** What the user has in the step 9 collections: sync records and the revision counter (by ObjectId userId), published copies (by authorId). */
async function syncHoldings(user) {
	const id = oid(user.id);
	return {
		programs: await collection("programs").countDocuments({ userId: id }),
		logEntries: await collection("logEntries").countDocuments({ userId: id }),
		settings: await collection("settings").countDocuments({ userId: id }),
		syncCounters: await collection("syncCounters").countDocuments({ userId: id }),
		publicPrograms: await collection("publicPrograms").countDocuments({ authorId: id }),
	};
}

/** The count of everything the user has, per collection. */
async function holdings(user) {
	const userId = oid(user.id);
	return {
		user: await collection("user").countDocuments({ _id: userId }),
		sessions: await collection("session").countDocuments({ userId }),
		accounts: await collection("account").countDocuments({ userId }),
		logs: await Log.countDocuments({ userId: user.id }),
		programs: await Program.countDocuments({ userId: user.id }),
		lists: await ProgramsList.countDocuments({ userId: user.id }),
	};
}

/**
 * Every collection's documents that mention the user: a JSON text search of each document for the id (string or
 * ObjectId, in any field) or the email. Returns `{ collection: count }` for the ones that do.
 */
async function leftovers(user) {
	const db = mongoose.connection.db;
	const found = {};
	for (const { name } of await db.listCollections().toArray()) {
		const docs = await db.collection(name).find({}).toArray();
		const hits = docs.filter((doc) => {
			const text = JSON.stringify(doc).toLowerCase();
			return text.includes(user.id.toLowerCase()) || text.includes(user.email.toLowerCase());
		});
		if (hits.length) found[name] = hits.length;
	}
	return found;
}

describe("POST /api/auth/delete-user", () => {
	it("401 without a session", async () => {
		const user = await registerUser();
		const res = await api().post(DELETE).send({ password: user.password });
		expect(res.status).toBe(401);
		expect(await collection("user").countDocuments()).toBe(1);
	});

	it("400 without a password, even with a fresh session; nothing is deleted", async () => {
		const user = await registerUser();
		await seed(user);
		const before = await holdings(user);
		// Each attempt from its own IP: deletion is limited to 3 per 10 s per IP (auth-rate-limit.test.js).
		for (const body of [{}, { password: "" }, { password: null }, { password: { $ne: null } }]) {
			const res = await authed("post", DELETE, user.token).set("X-Forwarded-For", uniqueIp()).send(body);
			expect(res.status).toBe(400);
		}
		const none = await authed("post", DELETE, user.token).set("X-Forwarded-For", uniqueIp()).send({});
		expect(none.body).toEqual({ message: "Password is required to delete the account" });
		expect(await holdings(user)).toEqual(before);
		expect(before).toEqual({ user: 1, sessions: 2, accounts: 1, logs: 1, programs: 1, lists: 1 });
	});

	it("400 INVALID_PASSWORD for a wrong password; nothing is deleted and the session stays", async () => {
		const user = await registerUser();
		await seed(user);
		const before = await holdings(user);
		const res = await authed("post", DELETE, user.token).send({ password: "wrong-password" });
		expect(res.status).toBe(400);
		expect(res.body).toEqual({ message: "Invalid password", code: "INVALID_PASSWORD" });
		expect(await holdings(user)).toEqual(before);
		expect((await api().get("/api/auth/get-session").set("Cookie", user.token)).body.user.id).toBe(user.id);
	});

	it("200 { success: true }; the user, sessions, accounts, log, programs and programs list are gone", async () => {
		const user = await registerUser();
		const second = await seed(user);
		const res = await authed("post", DELETE, user.token).send({ password: user.password });
		expect(res.status).toBe(200);
		expect(res.body).toEqual({ success: true, message: "User deleted" });
		expect(res.headers["set-cookie"].join("\n")).toMatch(/better-auth\.session_token=; Max-Age=0/);

		expect(await holdings(user)).toEqual({ user: 0, sessions: 0, accounts: 0, logs: 0, programs: 0, lists: 0 });
		// Neither cookie works any more, and the account can't sign in.
		for (const cookie of [user.token, second]) {
			expect((await api().get("/api/auth/get-session").set("Cookie", cookie)).body).toBeNull();
			expect((await authed("post", "/api/log/sync", cookie).send({})).status).toBe(401);
		}
		const again = await api().post("/api/auth/sign-in/email").set("X-Forwarded-For", uniqueIp()).send({ email: user.email, password: user.password });
		expect(again.status).toBe(401);
		// The email is free to register again.
		await registerUser({ email: user.email });
	});

	it("leaves other users' data, and published programs (public, no userId), alone", async () => {
		const user = await registerUser({ name: "Ann" });
		const other = await registerUser();
		await seed(user);
		await seed(other);
		await authed("post", "/api/program/publish", user.token).send({ name: "Open", fields: "[]" });
		const published = await Program.findOne({ name: "Open" }).lean();
		expect(published).toMatchObject({ isPublic: true, author: "Ann" });
		expect(published.userId).toBeUndefined();

		const res = await authed("post", DELETE, user.token).send({ password: user.password });
		expect(res.status).toBe(200);

		expect(await holdings(other)).toEqual({ user: 1, sessions: 2, accounts: 1, logs: 1, programs: 1, lists: 1 });
		expect(await Program.countDocuments({ name: "Open", isPublic: true })).toBe(1);
		expect((await api().get("/api/programs/public")).body).toHaveLength(1);
	});

	// https://github.com/Sebsterio/workout-optimizer/issues/39
	it("#39: no document in any collection mentions the user's id or email afterwards", async () => {
		const user = await registerUser({ name: "Ann" });
		await seed(user);
		await seedSync(user);
		await authed("post", "/api/program/publish", user.token).send({ name: "Open", fields: "[]" });
		// A bystander, so the scan can't pass just because the database is empty.
		const bystander = await registerUser();
		await seed(bystander);
		await seedSync(bystander);

		// The scan finds the user where it should before the deletion, in every collection that holds user data: the old
		// ones (legacyPrograms is the old program model's collection since step 9) and the new sync records, their
		// revision counter and the published copy.
		const before = await leftovers(user);
		expect(Object.keys(before).sort()).toEqual([
			"account",
			"legacyPrograms",
			"logEntries",
			"logs",
			"programs",
			"programs-lists",
			"publicPrograms",
			"session",
			"settings",
			"syncCounters",
			"user",
		]);

		const res = await authed("post", DELETE, user.token).send({ password: user.password });
		expect(res.status).toBe(200);

		const collections = (await mongoose.connection.db.listCollections().toArray()).map((c) => c.name);
		expect(collections).toEqual(
			expect.arrayContaining([
				"user",
				"session",
				"account",
				"verification",
				"rateLimit",
				"logs",
				"legacyPrograms",
				"programs-lists",
				"programs",
				"logEntries",
				"settings",
				"syncCounters",
				"publicPrograms",
			])
		);
		expect(await leftovers(user)).toEqual({});
		// The bystander is untouched.
		expect(await leftovers(bystander)).toMatchObject({
			user: 1,
			session: 2,
			account: 1,
			logs: 1,
			legacyPrograms: 1,
			"programs-lists": 1,
			programs: 1,
			logEntries: 1,
			settings: 1,
			syncCounters: 1,
			publicPrograms: 1,
		});
	});

	it("deletes the user's sync records, revision counter and published copies; another user's survive and still sync", async () => {
		const user = await registerUser({ name: "Ann" });
		const other = await registerUser({ name: "Bob" });
		await seedSync(user);
		const otherProgramId = await seedSync(other);
		expect(await syncHoldings(user)).toEqual({ programs: 1, logEntries: 1, settings: 1, syncCounters: 1, publicPrograms: 1 });

		const res = await authed("post", DELETE, user.token).send({ password: user.password });
		expect(res.status).toBe(200);

		expect(await syncHoldings(user)).toEqual({ programs: 0, logEntries: 0, settings: 0, syncCounters: 0, publicPrograms: 0 });
		expect(await syncHoldings(other)).toEqual({ programs: 1, logEntries: 1, settings: 1, syncCounters: 1, publicPrograms: 1 });

		// Bob's records are all still there, and his published copy is the one left in the library.
		const device = createDevice(other);
		await device.pull();
		expect(device.records.size).toBe(3);
		expect(device.get("program", otherProgramId).deleted).toBe(false);
		const library = (await api().get(LIBRARY)).body;
		expect(library.map((p) => p.author)).toEqual(["Bob"]);
	});

	it("is one transaction: when the last collection fails, nothing was deleted and the user stays; the answer is our JSON 500, logged through pino", async () => {
		const user = await registerUser();
		await seed(user);
		const before = await holdings(user);
		const cap = capturedLogger();
		const app = createApp({ logger: cap.logger });
		const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
		// The programs list is cleared last: its failure must roll back the log and the programs already deleted.
		const spy = vi.spyOn(ProgramsList, "deleteMany").mockRejectedValue(new Error("boom: secret internals"));
		try {
			const res = await request(app).post(DELETE).set("Origin", ORIGIN).set("Cookie", user.token).set("X-Forwarded-For", uniqueIp()).send({ password: user.password });
			expect(spy).toHaveBeenCalled();
			// Not Better Auth's own error, so its answer is ours: the JSON 500 with no internals.
			expect(res.status).toBe(500);
			expect(res.headers["content-type"]).toMatch(/application\/json/);
			expect(res.body).toEqual({ error: { code: "internal", message: "Something went wrong" } });
			expect(res.text).not.toContain("boom");
			// Logged through pino at error level, with the request id; nothing went to console.error.
			const logged = cap.lines().filter((l) => l.level === 50 && String(l.err?.message).includes("boom: secret internals"));
			expect(logged.length).toBeGreaterThan(0);
			expect(logged[0].req.id).toEqual(expect.any(String));
			expect(consoleError).not.toHaveBeenCalled();
		} finally {
			spy.mockRestore();
			consoleError.mockRestore();
		}
		expect(await holdings(user)).toEqual(before);
		expect((await api().get("/api/auth/get-session").set("Cookie", user.token)).body.user.id).toBe(user.id);
	});

	// Review of #127: the published copies are now cleared last, after the sync records.
	it("is one transaction with the sync data too: when the published copies fail to delete, every collection keeps its documents", async () => {
		const user = await registerUser();
		await seed(user);
		await seedSync(user);
		const before = { old: await holdings(user), sync: await syncHoldings(user) };
		expect(before.sync).toEqual({ programs: 1, logEntries: 1, settings: 1, syncCounters: 1, publicPrograms: 1 });
		const spy = vi.spyOn(PublicProgram, "deleteMany").mockRejectedValue(new Error("boom"));
		try {
			const res = await api().post(DELETE).set("Cookie", user.token).set("X-Forwarded-For", uniqueIp()).send({ password: user.password });
			expect(spy).toHaveBeenCalled();
			expect(res.status).toBe(500);
		} finally {
			spy.mockRestore();
		}
		expect({ old: await holdings(user), sync: await syncHoldings(user) }).toEqual(before);
	});
});

describe("afterDelete (a row written between our deletion and Better Auth's)", () => {
	// Best effort (review of #123): the account is already gone when afterDelete runs, so its failure is logged and the
	// deletion still answers 200 (with the cookie-clearing Set-Cookie), not a 500 that looks like a failed deletion.
	it("a failing second pass is logged through pino, and the deletion still answers 200", async () => {
		const user = await registerUser();
		await seed(user);
		const cap = capturedLogger();
		const app = createApp({ logger: cap.logger });
		const original = mongoose.connection.transaction.bind(mongoose.connection);
		let calls = 0;
		const spy = vi.spyOn(mongoose.connection, "transaction").mockImplementation(async (fn, options) => {
			calls += 1;
			if (calls === 2) throw new Error("boom: second pass");
			return original(fn, options);
		});
		try {
			const res = await request(app).post(DELETE).set("Origin", ORIGIN).set("Cookie", user.token).set("X-Forwarded-For", uniqueIp()).send({ password: user.password });
			expect(res.status).toBe(200);
			expect(String(res.headers["set-cookie"])).toMatch(/session_token=;/);
			expect(calls).toBe(2);
			const logged = cap.lines().filter((l) => l.level === 50 && String(l.err?.message).includes("boom: second pass"));
			expect(logged).toHaveLength(1);
		} finally {
			spy.mockRestore();
		}
		expect(await leftovers(user)).toEqual({});
	});

	// The race, staged deterministically: the first deleteUserData transaction (beforeDelete) commits, and then, before
	// Better Auth deletes the user, "another session" writes a program for the user. Only the second run, in afterDelete,
	// can remove it.
	it("removes a row another session wrote after the first deletion", async () => {
		const user = await registerUser();
		await seed(user);
		const original = mongoose.connection.transaction.bind(mongoose.connection);
		let calls = 0;
		const spy = vi.spyOn(mongoose.connection, "transaction").mockImplementation(async (fn, options) => {
			calls += 1;
			const result = await original(fn, options);
			if (calls === 1) await Program.create({ userId: user.id, id: "raced", name: "Raced", fields: "[]" });
			return result;
		});
		try {
			const res = await authed("post", DELETE, user.token).set("X-Forwarded-For", uniqueIp()).send({ password: user.password });
			expect(res.status).toBe(200);
			// Both hooks ran our deletion: before and after Better Auth's.
			expect(calls).toBe(2);
		} finally {
			spy.mockRestore();
		}
		expect(await Program.countDocuments({ userId: user.id })).toBe(0);
		expect(await holdings(user)).toEqual({ user: 0, sessions: 0, accounts: 0, logs: 0, programs: 0, lists: 0 });
		expect(await leftovers(user)).toEqual({});
	});

	it("removes a sync record another session wrote after the first deletion", async () => {
		const user = await registerUser();
		const original = mongoose.connection.transaction.bind(mongoose.connection);
		let calls = 0;
		const spy = vi.spyOn(mongoose.connection, "transaction").mockImplementation(async (fn, options) => {
			calls += 1;
			const result = await original(fn, options);
			// Written directly: going through /api/sync would run a transaction of its own, and the spy counts those.
			if (calls === 1) {
				const userId = oid(user.id);
				const stamp = "001796358870123:00000:00000000000000aa";
				await collection("programs").insertOne({ userId, id: "raced", hlc: stamp, rev: 1, deleted: false, data: {} });
				await collection("syncCounters").insertOne({ userId, rev: 1 });
				await collection("publicPrograms").insertOne({ id: randomUUID(), authorId: userId, author: "Raced", name: "R", description: "", fields: [], publishedAt: new Date() });
			}
			return result;
		});
		try {
			const res = await authed("post", DELETE, user.token).set("X-Forwarded-For", uniqueIp()).send({ password: user.password });
			expect(res.status).toBe(200);
			expect(calls).toBe(2);
		} finally {
			spy.mockRestore();
		}
		expect(await syncHoldings(user)).toEqual({ programs: 0, logEntries: 0, settings: 0, syncCounters: 0, publicPrograms: 0 });
		expect(await leftovers(user)).toEqual({});
	});

	it("deleteUserData is idempotent: a second call, or one for a user with nothing, does not fail and leaves others alone", async () => {
		const user = await registerUser();
		const other = await registerUser();
		await seed(user);
		await seed(other);
		await deleteUserData(user.id);
		expect((await holdings(user)).programs + (await holdings(user)).logs + (await holdings(user)).lists).toBe(0);
		await expect(deleteUserData(user.id)).resolves.toBeUndefined();
		await expect(deleteUserData(oid(String(new mongoose.Types.ObjectId())).toString())).resolves.toBeUndefined();
		// Our collections only: the account itself is Better Auth's to delete.
		expect(await holdings(user)).toMatchObject({ user: 1, accounts: 1, logs: 0, programs: 0, lists: 0 });
		expect(await holdings(other)).toEqual({ user: 1, sessions: 2, accounts: 1, logs: 1, programs: 1, lists: 1 });
	});
});
