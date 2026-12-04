// Characterization tests for server/routes/auth.ts.
import { describe, expect, it } from "vitest";

import { Log, Program, ProgramsList, User, api, authGuardTests, authed, jwt, registerUser, useDatabase } from "./helpers.js";

useDatabase();

describe("GET /api/auth", () => {
	authGuardTests("get", "/api/auth");

	it("returns { id, name } for a valid token", async () => {
		const user = await registerUser({ name: "Ann" });
		const res = await authed("get", "/api/auth", user.token);
		expect(res.status).toBe(200);
		expect(res.body).toEqual({ id: user.id, name: "Ann" });
	});

	it("400 for a valid token whose user was deleted", async () => {
		const user = await registerUser();
		await User.deleteMany({});
		const res = await authed("get", "/api/auth", user.token);
		expect(res.status).toBe(400);
		expect(res.body).toEqual({ error: { code: "bad_request", message: "User Does not exist" } });
	});
});

describe("POST /api/auth/register", () => {
	it("400 Invalid fields naming the missing one when name, email or password is missing", async () => {
		const full = { name: "A", email: "a@example.test", password: "pw" };
		for (const key of Object.keys(full)) {
			const body = { ...full };
			delete body[key];
			const res = await api().post("/api/auth/register").send(body);
			expect(res.status).toBe(400);
			expect(res.body).toEqual({
				error: { code: "bad_request", message: `Invalid fields: ${key}`, fields: [key] },
			});
		}
		expect(await User.countDocuments()).toBe(0);
	});

	it("200 { token, id, name }; stores a bcrypt hash, not the password", async () => {
		const res = await api().post("/api/auth/register").send({ name: "Ann", email: "ann@example.test", password: "secret" });
		expect(res.status).toBe(200);
		expect(Object.keys(res.body).sort()).toEqual(["id", "name", "token"]);
		expect(res.body.name).toBe("Ann");
		expect(jwt.verify(res.body.token, "test-jwt-secret").userId).toBe(res.body.id);

		const stored = await User.findById(res.body.id);
		expect(stored.email).toBe("ann@example.test");
		expect(stored.password).not.toBe("secret");
		expect(stored.password).toMatch(/^\$2[aby]\$10\$/);
	});

	it("403 User already exists for a duplicate email", async () => {
		const user = await registerUser();
		const res = await api().post("/api/auth/register").send({ name: "Other", email: user.email, password: "x" });
		expect(res.status).toBe(403);
		expect(res.body).toEqual({ error: { code: "forbidden", message: "User already exists" } });
		expect(await User.countDocuments()).toBe(1);
	});

	// #33 (fixed in M4 step 7): an operator object as email used to match any existing user; it is now a 400.
	it("400 for an operator object as email, and nothing is created", async () => {
		await registerUser();
		const res = await api()
			.post("/api/auth/register")
			.send({ name: "X", email: { $ne: null }, password: "pw" });
		expect(res.status).toBe(400);
		expect(res.body).toEqual({ error: { code: "bad_request", message: "Invalid fields: email", fields: ["email"] } });
		expect(await User.countDocuments()).toBe(1);
	});
});

describe("POST /api/auth/login", () => {
	it("400 Invalid fields without email or password", async () => {
		const cases = [
			[{}, ["email", "password"]],
			[{ email: "a@example.test" }, ["password"]],
			[{ password: "pw" }, ["email"]],
		];
		for (const [body, fields] of cases) {
			const res = await api().post("/api/auth/login").send(body);
			expect(res.status).toBe(400);
			expect(res.body).toEqual({
				error: { code: "bad_request", message: `Invalid fields: ${fields.join(", ")}`, fields },
			});
		}
	});

	it("200 { token, id, name } for the right password", async () => {
		const user = await registerUser({ name: "Ann" });
		const res = await api().post("/api/auth/login").send({ email: user.email, password: user.password });
		expect(res.status).toBe(200);
		expect(res.body.id).toBe(user.id);
		expect(res.body.name).toBe("Ann");
		expect(jwt.verify(res.body.token, "test-jwt-secret").userId).toBe(user.id);
	});

	it("400 with different messages for an unknown user and a wrong password", async () => {
		const user = await registerUser();
		const unknown = await api().post("/api/auth/login").send({ email: "nobody@example.test", password: "pw" });
		const wrong = await api().post("/api/auth/login").send({ email: user.email, password: "wrong" });
		expect(unknown.status).toBe(400);
		expect(unknown.body).toEqual({ error: { code: "bad_request", message: "User does not exist" } });
		expect(wrong.status).toBe(400);
		expect(wrong.body).toEqual({ error: { code: "bad_request", message: "Invalid credentials" } });
	});

	// https://github.com/Sebsterio/workout-optimizer/issues/37
	it.fails("#37: an unknown user and a wrong password get the same message", async () => {
		const user = await registerUser();
		const unknown = await api().post("/api/auth/login").send({ email: "nobody@example.test", password: "pw" });
		const wrong = await api().post("/api/auth/login").send({ email: user.email, password: "wrong" });
		expect(unknown.body.error.message).toBe(wrong.body.error.message);
	});

	// #33 (fixed in M4 step 7): the operator object used to log in as the first user (NoSQL injection).
	it("an operator object as email does not log in", async () => {
		const first = await registerUser({ name: "First" });
		await registerUser({ name: "Second" });
		const res = await api().post("/api/auth/login").send({ email: { $ne: null }, password: first.password });
		expect(res.status).toBe(400);
		expect(res.body).toEqual({ error: { code: "bad_request", message: "Invalid fields: email", fields: ["email"] } });
		expect(res.body.token).toBeUndefined();
	});

	// https://github.com/Sebsterio/workout-optimizer/issues/33
	it("#33: an operator object as email is rejected with 400", async () => {
		const first = await registerUser();
		const res = await api().post("/api/auth/login").send({ email: { $ne: null }, password: first.password });
		expect(res.status).toBe(400);
	});

	it("issued tokens carry no exp claim", async () => {
		const user = await registerUser();
		const res = await api().post("/api/auth/login").send({ email: user.email, password: user.password });
		expect(jwt.decode(res.body.token).exp).toBeUndefined();
	});

	// https://github.com/Sebsterio/workout-optimizer/issues/36
	it.fails("#36: issued tokens carry an exp claim", async () => {
		const user = await registerUser();
		const res = await api().post("/api/auth/login").send({ email: user.email, password: user.password });
		expect(jwt.decode(res.body.token).exp).toEqual(expect.any(Number));
	});

	it("repeated failed logins are never rate limited", async () => {
		const user = await registerUser();
		const statuses = [];
		for (let i = 0; i < 12; i++) {
			const res = await api().post("/api/auth/login").send({ email: user.email, password: "wrong" });
			statuses.push(res.status);
		}
		expect(new Set(statuses)).toEqual(new Set([400]));
	});

	// https://github.com/Sebsterio/workout-optimizer/issues/36
	it.fails("#36: repeated failed logins eventually get 429", async () => {
		const user = await registerUser();
		const statuses = [];
		for (let i = 0; i < 12; i++) {
			const res = await api().post("/api/auth/login").send({ email: user.email, password: "wrong" });
			statuses.push(res.status);
		}
		expect(statuses).toContain(429);
	});
});

describe("hardening headers (#36)", () => {
	// https://github.com/Sebsterio/workout-optimizer/issues/36 (fixed in M4 step 6)
	it("#36: CORS does not answer Access-Control-Allow-Origin: * for an arbitrary origin", async () => {
		const res = await api().get("/api/programs/public").set("Origin", "https://evil.example");
		expect(res.headers["access-control-allow-origin"]).toBeUndefined();
	});

	// https://github.com/Sebsterio/workout-optimizer/issues/36 (fixed in M4 step 6)
	it("#36: responses carry X-Content-Type-Options: nosniff", async () => {
		const res = await api().get("/api/programs/public");
		expect(res.headers["x-content-type-options"]).toBe("nosniff");
	});
});

describe("POST /api/auth/delete", () => {
	authGuardTests("post", "/api/auth/delete");

	it("400 Invalid fields without a password", async () => {
		const user = await registerUser();
		const res = await authed("post", "/api/auth/delete", user.token).send({});
		expect(res.status).toBe(400);
		expect(res.body).toEqual({
			error: { code: "bad_request", message: "Invalid fields: password", fields: ["password"] },
		});
	});

	it("400 Invalid credentials for a wrong password; the user stays", async () => {
		const user = await registerUser();
		const res = await authed("post", "/api/auth/delete", user.token).send({ password: "wrong" });
		expect(res.status).toBe(400);
		expect(res.body).toEqual({ error: { code: "bad_request", message: "Invalid credentials" } });
		expect(await User.countDocuments()).toBe(1);
	});

	it("400 User does not exist when the token's user is gone", async () => {
		const user = await registerUser();
		await User.deleteMany({});
		const res = await authed("post", "/api/auth/delete", user.token).send({ password: user.password });
		expect(res.status).toBe(400);
		expect(res.body).toEqual({ error: { code: "bad_request", message: "User does not exist" } });
	});

	it("200 with an empty body and removes the user", async () => {
		const user = await registerUser();
		const res = await authed("post", "/api/auth/delete", user.token).send({ password: user.password });
		expect(res.status).toBe(200);
		expect(res.text).toBe("");
		expect(await User.findById(user.id)).toBeNull();
	});

	async function seedData(user) {
		await Log.create({ userId: user.id, entries: [] });
		await Program.create({ userId: user.id, id: "p1", name: "P", fields: "[]" });
		await ProgramsList.create({ userId: user.id, saved: ["p1"] });
	}

	it("leaves the user's log, programs and programs-list behind", async () => {
		const user = await registerUser();
		await seedData(user);
		await authed("post", "/api/auth/delete", user.token).send({ password: user.password });
		expect(await Log.countDocuments({ userId: user.id })).toBe(1);
		expect(await Program.countDocuments({ userId: user.id })).toBe(1);
		expect(await ProgramsList.countDocuments({ userId: user.id })).toBe(1);
	});

	// https://github.com/Sebsterio/workout-optimizer/issues/39
	it.fails("#39: removes the user's log, programs and programs-list", async () => {
		const user = await registerUser();
		await seedData(user);
		await authed("post", "/api/auth/delete", user.token).send({ password: user.password });
		expect(await Log.countDocuments({ userId: user.id })).toBe(0);
		expect(await Program.countDocuments({ userId: user.id })).toBe(0);
		expect(await ProgramsList.countDocuments({ userId: user.id })).toBe(0);
	});
});
