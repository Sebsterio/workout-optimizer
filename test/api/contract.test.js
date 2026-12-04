// The endpoint contract as route() enforces it (M4 step 7, ADR 0023): Origin check, session, validation, stripping,
// the route inventory and the dev/test response check. Each endpoint's own behaviour is in its test file.
import * as shared from "@workout-optimizer/shared";
import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { errorHandler } from "../../server/middleware/errors.ts";
import { createRoute } from "../../server/route.ts";
import { ORIGIN, Program, User, api, authed, listRoutes, registerUser, useDatabase } from "./helpers.js";

useDatabase();

const FORBIDDEN = { error: { code: "forbidden", message: "Cross-origin request refused" } };

describe("Origin check (CSRF)", () => {
	it("refuses an unsafe request without Origin: 403 forbidden", async () => {
		const res = await api().post("/api/auth/login").unset("Origin").send({ email: "a@example.test", password: "pw" });
		expect(res.status).toBe(403);
		expect(res.body).toEqual(FORBIDDEN);
	});

	it("refuses an unsafe request from another origin", async () => {
		const res = await api().post("/api/auth/login").set("Origin", "https://evil.example").send({ email: "a@example.test", password: "pw" });
		expect(res.status).toBe(403);
		expect(res.body).toEqual(FORBIDDEN);
	});

	it("refuses DELETE without Origin too", async () => {
		const user = await registerUser();
		const res = await authed("delete", "/api/log", user.token).unset("Origin");
		expect(res.status).toBe(403);
		expect(res.body).toEqual(FORBIDDEN);
	});

	it("answers a GET without Origin", async () => {
		const res = await api().get("/api/health").unset("Origin");
		expect(res.status).toBe(200);
	});

	it("runs before the session check: no token and a bad origin is 403, not 401", async () => {
		const res = await api().post("/api/log/sync").set("Origin", "https://evil.example").send({});
		expect(res.status).toBe(403);
		expect(res.body).toEqual(FORBIDDEN);
	});
});

describe("validation", () => {
	it("names the failing path and never the value that was sent", async () => {
		const res = await api().post("/api/auth/register").send({ name: "A", email: 5, password: "secret-pw-value" });
		expect(res.status).toBe(400);
		expect(res.body).toEqual({ error: { code: "bad_request", message: "Invalid fields: email", fields: ["email"] } });
		expect(JSON.stringify(res.body)).not.toContain("secret-pw-value");
	});

	it("does not echo a sent value that is invalid", async () => {
		const res = await api().post("/api/auth/register").send({ name: "A", email: "not-an-email-SENTINEL", password: "pw" });
		expect(res.status).toBe(400);
		expect(res.body.error.fields).toEqual(["email"]);
		expect(JSON.stringify(res.body)).not.toContain("SENTINEL");
	});

	it("names a nested path, e.g. entries.0.dateStr", async () => {
		const user = await registerUser();
		const res = await authed("post", "/api/log/create", user.token).send({ entries: [{ content: "c" }] });
		expect(res.status).toBe(400);
		expect(res.body).toEqual({
			error: { code: "bad_request", message: "Invalid fields: entries.0.dateStr", fields: ["entries.0.dateStr"] },
		});
	});

	it("names at most 20 fields", async () => {
		const user = await registerUser();
		const entries = Array.from({ length: 30 }, () => ({ content: "c" }));
		const res = await authed("post", "/api/log/create", user.token).send({ entries });
		expect(res.status).toBe(400);
		expect(res.body.error.fields).toHaveLength(20);
		expect(res.body.error.fields).toEqual([...res.body.error.fields].sort());
	});

	it("runs before the handler: nothing is stored for an invalid body", async () => {
		const user = await registerUser();
		const res = await authed("post", "/api/program/create", user.token).send({ id: "p1", name: "x" });
		expect(res.status).toBe(400);
		expect(await Program.countDocuments()).toBe(0);
	});

	it("names a failing param as params.id", async () => {
		const user = await registerUser();
		for (const id of ["a.b", "a$b"]) {
			const res = await authed("delete", `/api/programs/${id}`, user.token);
			expect(res.status).toBe(400);
			expect(res.body).toEqual({
				error: { code: "bad_request", message: "Invalid fields: params.id", fields: ["params.id"] },
			});
		}
	});

	it("names a non-object body as body", async () => {
		const res = await api().post("/api/auth/login").set("Content-Type", "application/json").send("[1]");
		expect(res.status).toBe(400);
		expect(res.body.error.fields).toEqual(["body"]);
	});
});

describe("unknown keys", () => {
	it("are stripped: program create stores none of them, and userId is the session's", async () => {
		const user = await registerUser();
		const other = await registerUser();
		const res = await authed("post", "/api/program/create", user.token).send({
			id: "p1",
			name: "Push",
			fields: "[]",
			isAdmin: true,
			isPublic: true,
			userId: other.id,
		});
		expect(res.status).toBe(201);
		const raw = await Program.findOne({ id: "p1" }).lean();
		expect(raw.userId).toBe(user.id);
		expect(raw.isAdmin).toBeUndefined();
		expect(raw.isPublic).toBeUndefined();
	});

	it("are stripped on register: no isAdmin or _id is stored", async () => {
		const res = await api()
			.post("/api/auth/register")
			.send({ name: "Ann", email: "ann@example.test", password: "pw", isAdmin: true, _id: "000000000000000000000001" });
		expect(res.status).toBe(200);
		const raw = await User.findOne({ email: "ann@example.test" }).lean();
		expect(raw.isAdmin).toBeUndefined();
		expect(String(raw._id)).not.toBe("000000000000000000000001");
	});
});

describe("an endpoint without a body schema", () => {
	it("rejects a non-empty body: 400 fields [body]", async () => {
		const user = await registerUser();
		const res = await authed("delete", "/api/log", user.token).send({ x: 1 });
		expect(res.status).toBe(400);
		expect(res.body).toEqual({ error: { code: "bad_request", message: "Invalid fields: body", fields: ["body"] } });
	});

	it("accepts {} or no body", async () => {
		const user = await registerUser();
		// The handler answers 400 "Log does not exist" without a log, so create one before each delete.
		await authed("post", "/api/log/create", user.token).send({ entries: [] });
		expect((await authed("delete", "/api/log", user.token).send({})).status).toBe(200);
		await authed("post", "/api/log/create", user.token).send({ entries: [] });
		expect((await authed("delete", "/api/log", user.token)).status).toBe(200);
	});
});

describe('auth: "none"', () => {
	it("ignores a token: a bad one does not matter", async () => {
		const pub = await api().get("/api/programs/public").set("x-auth-token", "not-a-jwt");
		expect(pub.status).toBe(200);
		const reg = await api()
			.post("/api/auth/register")
			.set("x-auth-token", "not-a-jwt")
			.send({ name: "Ann", email: "ann@example.test", password: "pw" });
		expect(reg.status).toBe(200);
	});

	it("ignores a valid token too: the handler gets no user", async () => {
		const user = await registerUser();
		const res = await authed("post", "/api/auth/register", user.token).send({ name: "B", email: "b@example.test", password: "pw" });
		expect(res.status).toBe(200);
		expect(res.body.id).not.toBe(user.id);
	});
});

describe("route inventory", () => {
	const endpoints = Object.values(shared.endpoints);

	it("mounts every endpoint of the contract at its method and path", () => {
		expect(endpoints.length).toBeGreaterThan(0);
		const mounted = listRoutes();
		for (const e of endpoints) expect(mounted).toContain(`${e.method} ${e.path}`);
		expect(mounted).toHaveLength(endpoints.length);
	});
});

describe("field paths never echo client-sent keys", () => {
	const withRecord = shared.endpoint({
		method: "POST",
		path: "/api/test-record",
		auth: "none",
		request: { body: z.strictObject({ p: z.record(z.string().regex(/^[a-z]{1,5}$/), z.number()) }) },
		response: { status: 200, body: null },
	});
	const app = express();
	app.use(express.json());
	createRoute(app, { appOrigin: ORIGIN, checkResponses: true })(withRecord, () => undefined);
	app.use(errorHandler);

	it("a rejected record key is named `*`; a valid key with a bad value is named as is", async () => {
		const res = await request(app)
			.post("/api/test-record")
			.set("Origin", ORIGIN)
			.send({ p: { "SECRET-KEY": 1, xxxxx: "x" } });
		expect(res.status).toBe(400);
		expect(res.body.error.fields).toEqual(["p.*", "p.xxxxx"]);
		expect(res.text).not.toContain("SECRET");
	});

	it("a path segment longer than 40 characters is cut", async () => {
		const key = "abcde";
		const deep = shared.endpoint({
			method: "POST",
			path: "/api/test-long",
			auth: "none",
			request: { body: z.object({ m: z.record(z.string(), z.number()) }) },
			response: { status: 200, body: null },
		});
		const app2 = express();
		app2.use(express.json());
		createRoute(app2, { appOrigin: ORIGIN, checkResponses: true })(deep, () => undefined);
		app2.use(errorHandler);
		const longKey = key + "Z".repeat(60);
		const res = await request(app2).post("/api/test-long").set("Origin", ORIGIN).send({ m: { [longKey]: "x" } });
		expect(res.status).toBe(400);
		expect(res.body.error.fields).toEqual([`m.${longKey.slice(0, 40)}…`]);
	});
});

describe("response check (development and tests)", () => {
	const bad = shared.endpoint({
		method: "GET",
		path: "/api/test-bad-response",
		auth: "none",
		request: {},
		response: { status: 200, body: z.object({ n: z.number() }) },
	});
	// The handler's answer breaks the contract on purpose.
	const handler = () => ({ n: "not a number SENTINEL" });
	const build = (checkResponses) => {
		const app = express();
		createRoute(app, { appOrigin: ORIGIN, checkResponses })(bad, handler);
		app.use(errorHandler);
		return app;
	};

	it("answers 500 internal without details when the body does not match the contract", async () => {
		const res = await request(build(true)).get("/api/test-bad-response");
		expect(res.status).toBe(500);
		expect(res.body).toEqual({ error: { code: "internal", message: "Something went wrong" } });
		expect(res.text).not.toContain("SENTINEL");
	});

	it("with checkResponses: false the same handler answers 200", async () => {
		const res = await request(build(false)).get("/api/test-bad-response");
		expect(res.status).toBe(200);
		expect(res.body).toEqual({ n: "not a number SENTINEL" });
	});
});
