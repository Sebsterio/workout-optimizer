// Account deletion (M4 step 8, ADR 0024, #39): POST /api/auth/delete-user asks for the password, clears our own
// collections in one transaction (beforeDelete), then Better Auth deletes the user, its sessions and its accounts.
import { describe, expect, it, vi } from "vitest";

import { Log, Program, ProgramsList, api, authed, cookieHeader, mongoose, registerUser, uniqueIp, useDatabase } from "./helpers.js";

useDatabase();

const DELETE = "/api/auth/delete-user";
const collection = (name) => mongoose.connection.db.collection(name);
const oid = (id) => new mongoose.Types.ObjectId(id);

/** A log, a program and a programs list for the user, and a second sign-in (so there are two sessions). */
async function seed(user) {
	await Log.create({ userId: user.id, entries: [] });
	await Program.create({ userId: user.id, id: "p1", name: "P", fields: "[]" });
	await ProgramsList.create({ userId: user.id, saved: ["p1"] });
	const second = await api().post("/api/auth/sign-in/email").set("X-Forwarded-For", uniqueIp()).send({ email: user.email, password: user.password });
	return cookieHeader(second);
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
		await authed("post", "/api/program/publish", user.token).send({ name: "Open", fields: "[]" });
		// A bystander, so the scan can't pass just because the database is empty.
		const bystander = await registerUser();
		await seed(bystander);

		// The scan finds the user where it should before the deletion, in every collection that holds user data.
		const before = await leftovers(user);
		expect(Object.keys(before).sort()).toEqual(["account", "logs", "programs", "programs-lists", "session", "user"]);

		const res = await authed("post", DELETE, user.token).send({ password: user.password });
		expect(res.status).toBe(200);

		const collections = (await mongoose.connection.db.listCollections().toArray()).map((c) => c.name);
		expect(collections).toEqual(expect.arrayContaining(["user", "session", "account", "verification", "rateLimit", "logs", "programs", "programs-lists"]));
		expect(await leftovers(user)).toEqual({});
		// The bystander is untouched.
		expect(await leftovers(bystander)).toMatchObject({ user: 1, session: 2, account: 1, logs: 1, programs: 1, "programs-lists": 1 });
	});

	it("is one transaction: when the last collection fails, nothing was deleted and the user stays", async () => {
		const user = await registerUser();
		await seed(user);
		const before = await holdings(user);
		// The programs list is cleared last: its failure must roll back the log and the programs already deleted.
		const spy = vi.spyOn(ProgramsList, "deleteMany").mockRejectedValue(new Error("boom"));
		try {
			const res = await authed("post", DELETE, user.token).send({ password: user.password });
			expect(res.status).toBeGreaterThanOrEqual(500);
			expect(spy).toHaveBeenCalled();
		} finally {
			spy.mockRestore();
		}
		expect(await holdings(user)).toEqual(before);
		expect((await api().get("/api/auth/get-session").set("Cookie", user.token)).body.user.id).toBe(user.id);
	});
});
